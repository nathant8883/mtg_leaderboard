"""Response models for /api/decks"""
from datetime import datetime

from app.schemas.base import ApiModel


class DeckResponse(ApiModel):
    id: str
    name: str
    player_id: str
    commander: str
    commander_image_url: str | None
    colors: list[str]
    disabled: bool
    is_quick_deck: bool
    created_by_player_id: str | None
    created_at: datetime


class PendingDeckResponse(ApiModel):
    """A quick deck awaiting review by its owner"""
    id: str
    name: str
    player_id: str
    commander: str
    commander_image_url: str | None
    colors: list[str]
    disabled: bool
    is_quick_deck: bool
    created_by_player_id: str | None
    created_by_player_name: str
    created_at: datetime


# Deck ID -> number of matches it was played in
DeckMatchCounts = dict[str, int]
