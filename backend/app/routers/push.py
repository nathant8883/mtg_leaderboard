"""Registering the devices a player gets push notifications on."""
from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from app.config import settings
from app.middleware.auth import get_current_player
from app.models.player import Player
from app.models.push import PushTarget
from app.schemas.game_nights import PushKeyResponse, PushTargetResponse

router = APIRouter()


class PushTargetRequest(BaseModel):
    kind: Literal["expo", "web"]
    token: str  # Expo push token, or the web push subscription JSON


@router.get("/web-key", response_model=PushKeyResponse)
async def web_key():
    return {"public_key": settings.vapid_public_key or None}


@router.post("/targets", response_model=PushTargetResponse)
async def add_target(request: PushTargetRequest, current_player: Player = Depends(get_current_player)):
    """Register this device for the signed-in player (a device that changed hands moves to them)."""
    existing = await PushTarget.find_one(PushTarget.token == request.token)
    if existing:
        await existing.set({PushTarget.player_id: str(current_player.id), PushTarget.kind: request.kind})
    else:
        await PushTarget(player_id=str(current_player.id), kind=request.kind, token=request.token).insert()
    return {"ok": True}


@router.post("/targets/remove", response_model=PushTargetResponse)
async def remove_target(request: PushTargetRequest, current_player: Player = Depends(get_current_player)):
    await PushTarget.find(PushTarget.token == request.token,
                          PushTarget.player_id == str(current_player.id)).delete()
    return {"ok": True}
