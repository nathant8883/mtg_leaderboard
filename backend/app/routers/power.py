"""Deck power (the Power tab) and the pod's power rankings."""
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status

from app.middleware.auth import get_optional_player
from app.models.player import Player
from app.schemas.power import DeckPower, PlayerStyle, PowerRankings
from app.services.pod_data import season_scope_dep
from app.services.power import pod_power
from app.services.seasons import SeasonScope

router = APIRouter()


@router.get("/decks/{deck_id}", response_model=DeckPower, name="get_deck_power")
async def get_deck_power(deck_id: str, viewer: Optional[Player] = Depends(get_optional_player)):
    result = await pod_power.deck_power(deck_id, viewer)
    if result is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Deck not found")
    return result


@router.get("/rankings", response_model=PowerRankings, name="get_power_rankings")
async def get_power_rankings(viewer: Optional[Player] = Depends(get_optional_player),
                             scope: SeasonScope = Depends(season_scope_dep)):
    return await pod_power.pod_rankings(viewer, scope)


@router.get("/style/{player_id}", response_model=PlayerStyle, name="get_player_style")
async def get_player_style(player_id: str, viewer: Optional[Player] = Depends(get_optional_player)):
    return await pod_power.player_style(player_id, viewer)
