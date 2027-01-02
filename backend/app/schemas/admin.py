"""Response models for /api/admin: what the admin screens list, for a superuser or a pod admin"""
from datetime import datetime

from app.schemas.base import ApiModel
from app.schemas.decks import DeckResponse


class AdminPlayer(ApiModel):
    id: str
    name: str
    avatar: str | None
    picture: str | None
    custom_avatar: str | None
    kill_messages: list[str]
    deck_ids: list[str]
    created_at: datetime
    is_guest: bool
    # The pods of the admin's that the player is in (a guest: has played in)
    pod_ids: list[str]
    # Whether the admin may change their name and photo
    can_edit: bool


class AdminDeck(DeckResponse):
    # Whether the admin may change the deck
    can_edit: bool


class DeckTotals(ApiModel):
    games: int
    wins: int


class PodTotals(ApiModel):
    games: int
    seasons: int
    # Games of each player in this pod alone
    players: dict[str, int]


class AdminTotals(ApiModel):
    decks: dict[str, DeckTotals]
    players: dict[str, int]
    pods: dict[str, PodTotals]
