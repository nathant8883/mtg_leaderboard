"""JWT token utilities for authentication"""
from datetime import datetime, timedelta, timezone
from typing import Optional

from jose import JWTError, jwt

from app.config import settings


def create_access_token(player_id: str) -> str:
    """
    Create a short-lived JWT access token for a player

    Args:
        player_id: The player's ID to encode in the token

    Returns:
        JWT token string
    """
    now = datetime.now(timezone.utc)
    to_encode = {
        "sub": player_id,
        "iat": now,
        "exp": now + timedelta(minutes=settings.access_token_minutes),
        "iss": settings.jwt_issuer,
        "aud": settings.jwt_audience,
        "typ": "access",
    }
    return jwt.encode(to_encode, settings.jwt_secret_key, algorithm=settings.jwt_algorithm)


def verify_token(token: str) -> Optional[str]:
    """
    Verify a JWT access token and extract the player ID

    Tokens issued before refresh tokens existed carry only sub/exp (90-day
    lifetime); they stay valid until they expire so nobody is logged out
    by the upgrade.

    Args:
        token: JWT token string

    Returns:
        Player ID if token is valid, None otherwise
    """
    try:
        claims = jwt.get_unverified_claims(token)
        if "typ" in claims:
            payload = jwt.decode(
                token,
                settings.jwt_secret_key,
                algorithms=[settings.jwt_algorithm],
                audience=settings.jwt_audience,
                issuer=settings.jwt_issuer,
            )
            if payload.get("typ") != "access":
                return None
        else:
            payload = jwt.decode(token, settings.jwt_secret_key, algorithms=[settings.jwt_algorithm])
        return payload.get("sub")
    except JWTError:
        return None
