"""Verify Google / Apple ID tokens from native sign-in and map them to players"""
import time
from dataclasses import dataclass
from typing import Optional

import httpx
from fastapi import HTTPException, status
from jose import JWTError, jwt

from app.config import settings
from app.models.player import Player

GOOGLE_JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs"
GOOGLE_ISSUERS = ("https://accounts.google.com", "accounts.google.com")
APPLE_JWKS_URL = "https://appleid.apple.com/auth/keys"
APPLE_ISSUER = "https://appleid.apple.com"
JWKS_TTL_SECONDS = 3600

# Hardcoded superuser emails
SUPERUSER_EMAILS = ["nathant8883@yahoo.com"]

_jwks_cache: dict[str, tuple[float, dict]] = {}


@dataclass
class VerifiedIdentity:
    provider: str  # "google" | "apple"
    subject: str
    email: Optional[str]
    name: Optional[str] = None
    picture: Optional[str] = None


async def _get_jwks(url: str, force: bool = False) -> dict:
    cached = _jwks_cache.get(url)
    if cached and not force and time.monotonic() - cached[0] < JWKS_TTL_SECONDS:
        return cached[1]
    async with httpx.AsyncClient(timeout=10) as client:
        resp = await client.get(url)
        resp.raise_for_status()
        jwks = resp.json()
    _jwks_cache[url] = (time.monotonic(), jwks)
    return jwks


async def _decode(token: str, jwks_url: str, audiences: list[str]) -> dict:
    """Decode an RS256 ID token against a provider's JWKS, checking audience.

    Refetches the key set once on failure in case the provider rotated keys.
    """
    if not audiences:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Sign-in provider not configured")

    for force in (False, True):
        jwks = await _get_jwks(jwks_url, force=force)
        try:
            claims = jwt.decode(token, jwks, algorithms=["RS256"], options={"verify_aud": False, "verify_at_hash": False})
        except JWTError:
            continue
        if claims.get("aud") not in audiences:
            break
        return claims
    raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid identity token")


async def verify_google_id_token(id_token: str) -> VerifiedIdentity:
    audiences = [a for a in [settings.google_client_id, *settings.google_native_client_ids] if a]
    claims = await _decode(id_token, GOOGLE_JWKS_URL, audiences)
    if claims.get("iss") not in GOOGLE_ISSUERS or not claims.get("email_verified"):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid identity token")
    return VerifiedIdentity(
        provider="google",
        subject=claims["sub"],
        email=claims.get("email"),
        name=claims.get("name"),
        picture=claims.get("picture"),
    )


async def verify_apple_identity_token(identity_token: str, name: Optional[str] = None) -> VerifiedIdentity:
    """Apple only sends the user's name to the app on first sign-in, so the
    client passes it alongside the token."""
    claims = await _decode(identity_token, APPLE_JWKS_URL, settings.apple_client_ids)
    if claims.get("iss") != APPLE_ISSUER:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid identity token")
    email_verified = claims.get("email_verified") in (True, "true")
    return VerifiedIdentity(
        provider="apple",
        subject=claims["sub"],
        email=claims.get("email") if email_verified else None,
        name=name,
    )


async def find_or_create_player(identity: VerifiedIdentity) -> Player:
    """Find the player for a verified identity (by provider ID, then email), creating one if needed"""
    id_field = Player.google_id if identity.provider == "google" else Player.apple_id
    player = await Player.find_one(id_field == identity.subject, Player.deleted_at == None)  # noqa: E711

    if not player and identity.email:
        # Link to an existing account with the same email (e.g. Google user now signing in with Apple)
        player = await Player.find_one(Player.email == identity.email, Player.deleted_at == None)  # noqa: E711

    is_superuser = identity.email in SUPERUSER_EMAILS if identity.email else False

    if not player:
        display = identity.name or (identity.email.split("@")[0] if identity.email else "Player")
        player = Player(
            name=display,
            email=identity.email,
            picture=identity.picture,
            avatar=display[0].upper(),
            is_superuser=is_superuser,
        )
        if identity.provider == "google":
            player.google_id = identity.subject
        else:
            player.apple_id = identity.subject
        await player.insert()
        return player

    update_data = {}
    if identity.provider == "google" and not player.google_id:
        update_data[Player.google_id] = identity.subject
    if identity.provider == "apple" and not player.apple_id:
        update_data[Player.apple_id] = identity.subject
    if identity.email and not player.email:
        update_data[Player.email] = identity.email
    if identity.picture and not player.picture:
        update_data[Player.picture] = identity.picture
    # Always ensure superuser status is correct for hardcoded emails
    if is_superuser and not player.is_superuser:
        update_data[Player.is_superuser] = True
    if update_data:
        await player.set(update_data)
    return player
