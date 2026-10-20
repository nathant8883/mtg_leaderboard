"""Refresh-token rotation and single-use auth codes"""
import hashlib
import secrets
from datetime import datetime, timedelta
from typing import Optional

from fastapi import HTTPException, status

from app.config import settings
from app.models.auth_token import AuthCode, RefreshToken
from app.utils.jwt import create_access_token

AUTH_CODE_TTL = timedelta(minutes=2)
# A refresh token rotated this recently may be presented again (e.g. two tabs
# refreshing at once, or a response lost to a flaky network) without being
# treated as theft.
REUSE_GRACE = timedelta(seconds=30)


def _hash(raw: str) -> str:
    return hashlib.sha256(raw.encode()).hexdigest()


def _unauthorized(detail: str) -> HTTPException:
    return HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=detail)


async def _new_refresh_token(player_id: str, family_id: str, client: Optional[str]) -> str:
    raw = secrets.token_urlsafe(48)
    await RefreshToken(
        player_id=player_id,
        token_hash=_hash(raw),
        family_id=family_id,
        client=client,
        expires_at=datetime.utcnow() + timedelta(days=settings.refresh_token_days),
    ).insert()
    return raw


def _token_response(player_id: str, refresh_token: str) -> dict:
    return {
        "access_token": create_access_token(player_id),
        "refresh_token": refresh_token,
        "token_type": "bearer",
        "expires_in": settings.access_token_minutes * 60,
    }


async def issue_tokens(player_id: str, client: Optional[str] = None) -> dict:
    """Start a new refresh-token family (a fresh login)"""
    refresh = await _new_refresh_token(player_id, secrets.token_hex(16), client)
    return _token_response(player_id, refresh)


async def rotate_refresh_token(raw: str) -> dict:
    """Exchange a refresh token for a new token pair"""
    token = await RefreshToken.find_one(RefreshToken.token_hash == _hash(raw))
    now = datetime.utcnow()
    if token is None or token.expires_at <= now:
        raise _unauthorized("Invalid refresh token")

    if token.revoked_at is not None:
        if token.replaced_by_hash and now - token.revoked_at <= REUSE_GRACE:
            # Hand back a fresh token in the same family rather than failing a benign race
            refresh = await _new_refresh_token(token.player_id, token.family_id, token.client)
            return _token_response(token.player_id, refresh)
        await revoke_family(token.family_id)
        raise _unauthorized("Refresh token reuse detected")

    refresh = await _new_refresh_token(token.player_id, token.family_id, token.client)
    await token.set({RefreshToken.revoked_at: now, RefreshToken.replaced_by_hash: _hash(refresh)})
    return _token_response(token.player_id, refresh)


async def revoke_family(family_id: str) -> None:
    await RefreshToken.find(
        RefreshToken.family_id == family_id, RefreshToken.revoked_at == None  # noqa: E711
    ).update({"$set": {"revoked_at": datetime.utcnow()}})


async def revoke_refresh_token(raw: str) -> None:
    """Log out one session: revoke the family the token belongs to"""
    token = await RefreshToken.find_one(RefreshToken.token_hash == _hash(raw))
    if token:
        await revoke_family(token.family_id)


async def revoke_all_for_player(player_id: str) -> None:
    await RefreshToken.find(
        RefreshToken.player_id == player_id, RefreshToken.revoked_at == None  # noqa: E711
    ).update({"$set": {"revoked_at": datetime.utcnow()}})


async def create_auth_code(player_id: str) -> str:
    raw = secrets.token_urlsafe(32)
    await AuthCode(
        code_hash=_hash(raw), player_id=player_id, expires_at=datetime.utcnow() + AUTH_CODE_TTL
    ).insert()
    return raw


async def redeem_auth_code(raw: str) -> str:
    """Consume a single-use auth code and return its player ID"""
    code = await AuthCode.find_one(AuthCode.code_hash == _hash(raw))
    if code is None:
        raise _unauthorized("Invalid or expired code")
    await code.delete()
    if code.expires_at <= datetime.utcnow():
        raise _unauthorized("Invalid or expired code")
    return code.player_id
