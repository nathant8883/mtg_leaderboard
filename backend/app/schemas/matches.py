"""Response models for /api/matches"""
from datetime import date, datetime

from app.schemas.base import ApiModel


class MatchPlayerResponse(ApiModel):
    player_id: str
    player_name: str
    deck_id: str
    deck_name: str
    deck_colors: list[str]
    elimination_order: int | None
    is_winner: bool
    eliminated_by_player_id: str | None
    elimination_type: str | None  # "kill" | "scoop" by convention; not validated on write
    is_alt_win: bool = False  # The winner won by an alternative win condition
    borrowed_from_player_id: str | None
    borrowed_from_player_name: str | None
    turn_seconds: int | None = None  # Time on their turns, when the turn timers were on
    turns: int | None = None
    commander_image_url: str | None  # Current art of the deck played (None for draft/deleted decks)
    elo_change: float | None  # None when the match isn't Elo-rated (no pod)
    elo_after: float | None


class MatchResponse(ApiModel):
    id: str
    players: list[MatchPlayerResponse]
    winner_player_id: str
    winner_deck_id: str
    pod_id: str | None
    event_id: str | None
    event_round: int | None
    game_night_id: str | None = None
    match_date: date
    duration_seconds: int | None
    first_player_position: int | None
    started_at: datetime | None = None
    created_at: datetime
