"""
Response models for season endpoints (season list, awards, hall of fame, recap).

SeasonStandingsResponse lives in app.schemas.leaderboard, since it embeds
leaderboard rows and the leaderboard models already import SeasonResponse.
"""
from datetime import date, datetime
from typing import Optional

from app.models.season import AwardType
from app.schemas.base import ApiModel


class SeasonResponse(ApiModel):
    """A season as returned by season_to_dict()."""
    number: int
    label: str
    quarter_label: str
    start: date
    end: date  # Inclusive
    is_current: bool
    is_complete: bool
    days_remaining: int


class SeasonListEntry(SeasonResponse):
    """Season in the season list, with whether its awards are finalized for the caller's pod."""
    finalized: bool


class SeasonListResponse(ApiModel):
    current: Optional[SeasonListEntry]
    seasons: list[SeasonListEntry]
    today: date


class SeasonBadge(ApiModel):
    """Compact award reference shown next to players/decks on leaderboards."""
    season: int
    award_type: AwardType
    placement: int


class SeasonAwardStats(ApiModel):
    """
    Award stats snapshot. Keys depend on award_type (player_placement has all
    but deck-only ones; deck_placement has no Elo; peak_elo has no losses or
    win_rate), so absent keys are omitted, not null.
    """
    games_played: Optional[int] = None
    wins: Optional[int] = None
    losses: Optional[int] = None
    win_rate: Optional[float] = None
    elo: Optional[int] = None
    peak_elo: Optional[int] = None


class SeasonAwardResponse(ApiModel):
    id: str
    pod_id: str
    season: int
    award_type: AwardType
    placement: int
    player_id: str
    player_name: str
    player_picture: Optional[str]
    player_custom_avatar: Optional[str]
    deck_id: Optional[str]
    deck_name: Optional[str]
    commander: Optional[str]
    commander_image_url: Optional[str]
    colors: list[str]
    stats: SeasonAwardStats
    awarded_at: datetime


class SeasonAwardWithPod(SeasonAwardResponse):
    """Award with its pod's name (null if the pod no longer exists)."""
    pod_name: Optional[str]


class HallOfFameSeason(ApiModel):
    season: SeasonResponse
    awards: list[SeasonAwardResponse]


class RecapTopDeck(ApiModel):
    deck_id: str
    deck_name: str
    commander: Optional[str]  # Null if the deck has since been deleted
    commander_image_url: Optional[str]
    colors: list[str]
    games_played: int
    wins: int


class RecapChampion(ApiModel):
    player_id: str
    player_name: str
    picture: Optional[str]
    custom_avatar: Optional[str]
    elo: Optional[int]


class SeasonRecapResponse(ApiModel):
    season: SeasonResponse
    pod_id: str
    pod_name: Optional[str]
    games_played: int
    wins: int
    losses: int
    win_rate: float | int  # 0 (int) when the player has no games
    rank: Optional[int]
    ranked_count: int
    games_needed: int
    elo: Optional[int]
    peak_elo: Optional[int]
    top_deck: Optional[RecapTopDeck]
    awards: list[SeasonAwardResponse]
    champion: Optional[RecapChampion]
    total_games: int


class RecapSeenResponse(ApiModel):
    ok: bool


class SeasonFinalizeResponse(ApiModel):
    season: int
    awards_by_pod: dict[str, int]  # pod_id -> number of awards written
