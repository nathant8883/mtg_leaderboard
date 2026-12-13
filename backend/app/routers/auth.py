"""Authentication router with Google OAuth"""
from fastapi import APIRouter, HTTPException, status, Depends
from fastapi.responses import RedirectResponse
from authlib.integrations.starlette_client import OAuth
from starlette.requests import Request
from pydantic import BaseModel, Field, field_validator
import base64
import re

from typing import Literal, Optional

from app.config import settings
from app.models.player import Player
from app.models.pod import Pod
from app.middleware.auth import get_current_player
from app.schemas.auth import (
    AccountExportResponse,
    LoginResponse,
    LogoutResponse,
    MeResponse,
    ProfileResponse,
    SwitchPodResponse,
    TokenPairResponse,
    DiceResponse,
)
from app.services.account import delete_account, export_account
from app.services.dice import DICE, PLUS_DICE, has_plus
from app.services.images import is_image_address
from app.services.power import pod_power
from app.services.identity import (
    VerifiedIdentity,
    find_or_create_player,
    verify_apple_identity_token,
    verify_google_id_token,
)
from app.services.tokens import (
    create_auth_code,
    issue_tokens,
    redeem_auth_code,
    revoke_refresh_token,
    rotate_refresh_token,
)
from app.utils.jwt import create_access_token
from beanie import PydanticObjectId

router = APIRouter()

ClientType = Literal["web", "ios", "android"]


class CodeExchangeRequest(BaseModel):
    code: str


class RefreshRequest(BaseModel):
    refresh_token: str


class LogoutRequest(BaseModel):
    refresh_token: Optional[str] = None


class GoogleNativeLoginRequest(BaseModel):
    id_token: str
    client: ClientType


class AppleNativeLoginRequest(BaseModel):
    identity_token: str
    client: ClientType
    name: Optional[str] = None  # Apple only provides it to the app on first sign-in


def serialize_login_player(player: Player) -> dict:
    return {
        "id": str(player.id),
        "name": player.name,
        "email": player.email,
        "avatar": player.avatar,
        "picture": player.picture,
    }


async def login_response(player: Player, client: Optional[str]) -> dict:
    return {**await issue_tokens(str(player.id), client), "player": serialize_login_player(player)}


class PlayerProfileUpdate(BaseModel):
    """Schema for updating player profile (name, custom avatar, kill messages)"""
    name: str = Field(..., min_length=3, max_length=50)
    custom_avatar: str | None = None
    kill_messages: list[str] | None = None

    @field_validator('name')
    @classmethod
    def validate_name(cls, v: str) -> str:
        """Validate name is not empty after stripping whitespace"""
        if not v or not v.strip():
            raise ValueError("Name cannot be empty")
        return v.strip()

    @field_validator('custom_avatar')
    @classmethod
    def validate_custom_avatar(cls, v: str | None) -> str | None:
        """Validate custom_avatar is valid base64, None (leave as is) or "" (remove it)"""
        if v is None or v == "":
            return v
        # The address this API sent the photo as: the client is handing back what it was given
        if is_image_address(v):
            return None

        # Check if it's a data URI (data:image/png;base64,...)
        data_uri_pattern = r'^data:image/(jpeg|jpg|png|gif|webp);base64,(.+)$'
        match = re.match(data_uri_pattern, v)

        if match:
            # Extract the base64 part
            base64_data = match.group(2)
        else:
            # Assume it's raw base64
            base64_data = v

        try:
            # Try to decode to verify it's valid base64
            decoded = base64.b64decode(base64_data, validate=True)

            # Check decoded size (max ~2MB)
            if len(decoded) > 2 * 1024 * 1024:
                raise ValueError("Image size too large (max 2MB)")

            return v  # Return original value (with data URI if present)
        except Exception:
            raise ValueError("Invalid base64 image data")

    @field_validator('kill_messages')
    @classmethod
    def validate_kill_messages(cls, v: list[str] | None) -> list[str] | None:
        """Validate kill messages: max 5 messages, 50 chars each"""
        if v is None:
            return None

        # Strip whitespace and filter empty strings
        cleaned = [msg.strip() for msg in v if msg and msg.strip()]

        # Max 5 messages
        if len(cleaned) > 5:
            raise ValueError("Maximum 5 kill messages allowed")

        # Each message max 50 characters
        for msg in cleaned:
            if len(msg) > 50:
                raise ValueError("Each kill message must be 50 characters or less")

        return cleaned


# Initialize OAuth client
oauth = OAuth()
oauth.register(
    name='google',
    client_id=settings.google_client_id,
    client_secret=settings.google_client_secret,
    server_metadata_url='https://accounts.google.com/.well-known/openid-configuration',
    client_kwargs={'scope': 'openid email profile'}
)


@router.get(
    "/google/login",
    response_class=RedirectResponse,
    status_code=status.HTTP_302_FOUND,
    responses={302: {"description": "Redirect to Google's consent screen"}},
)
async def google_login(request: Request):
    """Initiate Google OAuth flow"""
    redirect_uri = settings.google_redirect_uri
    return await oauth.google.authorize_redirect(request, redirect_uri)


@router.get(
    "/google/callback",
    response_class=RedirectResponse,
    status_code=status.HTTP_307_TEMPORARY_REDIRECT,
    responses={307: {"description": "Redirect to the frontend login page with a code or an error"}},
)
async def google_callback(request: Request):
    """Handle Google OAuth callback"""
    try:
        # Get the OAuth token from Google
        token = await oauth.google.authorize_access_token(request)

        # Get user info from Google
        user_info = token.get('userinfo')
        if not user_info:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Failed to get user info from Google"
            )

        if not user_info.get('sub') or not user_info.get('email'):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Missing required user information"
            )

        player = await find_or_create_player(VerifiedIdentity(
            provider="google",
            subject=user_info['sub'],
            email=user_info['email'],
            name=user_info.get('name'),
            picture=user_info.get('picture'),
        ))

        # Single-use code the web app exchanges at /token for a token pair.
        # `token` is a legacy access token for clients still on the old build;
        # remove once they've all updated.
        code = await create_auth_code(str(player.id))
        access_token = create_access_token(str(player.id))

        # Redirect to frontend login page with token
        redirect_url = f"{settings.frontend_url}/login?code={code}&token={access_token}"
        return RedirectResponse(url=redirect_url)

    except Exception as e:
        import traceback
        print(f"OAuth error: {e}")
        print(f"Full traceback: {traceback.format_exc()}")
        # Redirect to frontend with error
        return RedirectResponse(url=f"{settings.frontend_url}/login?error=auth_failed")


@router.get("/me", response_model=MeResponse)
async def get_me(current_player: Player = Depends(get_current_player)):
    """Get current authenticated player"""
    return {
        "id": str(current_player.id),
        "name": current_player.name,
        "email": current_player.email,
        "avatar": current_player.avatar,
        "picture": current_player.picture,
        "custom_avatar": current_player.custom_avatar,
        "kill_messages": current_player.kill_messages,
        "deck_ids": current_player.deck_ids,
        "is_superuser": current_player.is_superuser,
        "pod_ids": current_player.pod_ids,
        "current_pod_id": current_player.current_pod_id,
        "discord_username": current_player.discord_username,
        "dice": current_player.dice,
        "has_plus": await has_plus(current_player),
        "created_at": current_player.created_at
    }


class DiceUpdate(BaseModel):
    dice: Literal[DICE]  # type: ignore[valid-type]


@router.put("/dice", response_model=DiceResponse)
async def set_dice(update: DiceUpdate, current_player: Player = Depends(get_current_player)):
    """Pick the die the player rolls for first player. The loud dice need a pod on Pod Pal Plus."""
    if update.dice in PLUS_DICE and update.dice != current_player.dice and not await has_plus(current_player):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Pod Pal Plus required")
    await current_player.set({Player.dice: update.dice})
    return {"dice": update.dice}


@router.put("/profile", response_model=ProfileResponse)
async def update_profile(
    profile_update: PlayerProfileUpdate,
    current_player: Player = Depends(get_current_player)
):
    """Update current player's profile (name, custom avatar, and/or kill messages)"""
    update_data = {}

    # Update name if provided
    if profile_update.name:
        update_data[Player.name] = profile_update.name

    # Update or remove custom_avatar
    if profile_update.custom_avatar is not None:
        if profile_update.custom_avatar == "":
            # Empty string means remove custom avatar
            update_data[Player.custom_avatar] = None
        else:
            update_data[Player.custom_avatar] = profile_update.custom_avatar

    # Update kill_messages if provided
    if profile_update.kill_messages is not None:
        update_data[Player.kill_messages] = profile_update.kill_messages

    # Apply updates if any
    if update_data:
        await current_player.set(update_data)
        if Player.name in update_data:
            pod_power.clear()  # names in the power rankings

    # Return updated player data
    return {
        "id": str(current_player.id),
        "name": current_player.name,
        "email": current_player.email,
        "avatar": current_player.avatar,
        "picture": current_player.picture,
        "custom_avatar": current_player.custom_avatar,
        "kill_messages": current_player.kill_messages,
        "deck_ids": current_player.deck_ids,
        "is_superuser": current_player.is_superuser,
        "created_at": current_player.created_at
    }


@router.post("/token", response_model=LoginResponse)
async def exchange_code(request: CodeExchangeRequest):
    """Exchange the single-use code from the OAuth redirect for a token pair"""
    player_id = await redeem_auth_code(request.code)
    player = await Player.get(PydanticObjectId(player_id))
    if not player or player.deleted_at:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Player not found")
    return await login_response(player, "web")


@router.post("/refresh", response_model=TokenPairResponse)
async def refresh(request: RefreshRequest):
    """Rotate a refresh token: returns a new access token and a new refresh token"""
    return await rotate_refresh_token(request.refresh_token)


@router.post("/google/native", response_model=LoginResponse)
async def google_native_login(request: GoogleNativeLoginRequest):
    """Sign in with a Google ID token obtained by the native app"""
    identity = await verify_google_id_token(request.id_token)
    player = await find_or_create_player(identity)
    return await login_response(player, request.client)


@router.post("/apple/native", response_model=LoginResponse)
async def apple_native_login(request: AppleNativeLoginRequest):
    """Sign in with an Apple identity token obtained by the native app"""
    identity = await verify_apple_identity_token(request.identity_token, request.name)
    player = await find_or_create_player(identity)
    return await login_response(player, request.client)


@router.post("/logout", response_model=LogoutResponse)
async def logout(request: Optional[LogoutRequest] = None):
    """Revoke the session's refresh token (access tokens expire on their own)"""
    if request and request.refresh_token:
        await revoke_refresh_token(request.refresh_token)
    return {"message": "Logged out successfully"}


@router.delete("/me", status_code=status.HTTP_204_NO_CONTENT)
async def delete_me(current_player: Player = Depends(get_current_player)):
    """Permanently delete the current account's personal data and sign out everywhere"""
    await delete_account(current_player)


@router.get("/me/export", response_model=AccountExportResponse)
async def export_me(current_player: Player = Depends(get_current_player)):
    """Download everything stored about the current account"""
    return await export_account(current_player)


@router.post("/dev/login", response_model=LoginResponse)
async def dev_login():
    """Development-only login endpoint that creates/returns a test user

    WARNING: This endpoint should only be enabled in development!
    """
    if settings.environment != "development":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This endpoint is only available in development mode"
        )

    # Find or create a test user
    test_email = "dev@test.local"
    player = await Player.find_one(Player.email == test_email)

    if not player:
        # Create test player
        player = Player(
            name="Dev User",
            email=test_email,
            avatar="D",
            picture="https://api.dicebear.com/7.x/avataaars/svg?seed=Dev"
        )
        await player.insert()

    return await login_response(player, "web")


@router.post("/switch-pod", response_model=SwitchPodResponse)
async def switch_pod(
    pod_id: str,
    current_player: Player = Depends(get_current_player)
):
    """Switch current player's active pod"""
    # Verify pod exists
    try:
        pod = await Pod.get(PydanticObjectId(pod_id))
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Pod not found"
        )

    if not pod:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Pod not found"
        )

    # Check if player is member or superuser
    player_id_str = str(current_player.id)
    if player_id_str not in pod.member_ids and not current_player.is_superuser:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You must be a member of this pod to switch to it"
        )

    # Update current pod
    await current_player.set({Player.current_pod_id: pod_id})

    return {
        "message": "Switched pod successfully",
        "current_pod_id": pod_id,
        "pod_name": pod.name
    }
