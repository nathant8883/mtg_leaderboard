"""Authentication middleware and dependencies"""
from typing import Optional

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials

from app.models.player import Player
from app.utils.jwt import verify_token

security = HTTPBearer(auto_error=False)


async def get_current_player(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security)
) -> Player:
    """
    Get the currently authenticated player from JWT token

    Raises:
        HTTPException: If token is invalid or player not found
    """
    if credentials is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Not authenticated",
            headers={"WWW-Authenticate": "Bearer"},
        )

    token = credentials.credentials
    player_id = verify_token(token)

    if player_id is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication credentials",
            headers={"WWW-Authenticate": "Bearer"},
        )

    player = await Player.get(player_id)
    if player is None or player.deleted_at is not None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Player not found",
        )

    return player


async def get_optional_player(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security)
) -> Optional[Player]:
    """
    Get the currently authenticated player, but don't require authentication

    Returns:
        Player object if authenticated, None if not
    """
    if credentials is None:
        return None

    token = credentials.credentials
    player_id = verify_token(token)

    if player_id is None:
        return None

    player = await Player.get(player_id)
    if player is not None and player.deleted_at is not None:
        return None
    return player


async def get_superuser(
    current_player: Player = Depends(get_current_player)
) -> Player:
    """Require the authenticated player to be a superuser"""
    if not current_player.is_superuser:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Superuser access required",
        )
    return current_player
