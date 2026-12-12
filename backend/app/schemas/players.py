"""Response models for /api/players"""
from datetime import date, datetime

from app.models.season import AwardType
from app.schemas.base import ApiModel


class PlayerSummary(ApiModel):
    id: str
    name: str
    avatar: str | None
    deck_ids: list[str]
    created_at: datetime


class PodPlayerResponse(ApiModel):
    """A player as listed in GET /players/"""
    id: str
    name: str
    avatar: str | None
    picture: str | None
    custom_avatar: str | None
    kill_messages: list[str]
    dice: str | None = None
    deck_ids: list[str]
    created_at: datetime


class PlayerSearchResult(ApiModel):
    id: str
    name: str
    avatar: str | None
    picture: str | None
    custom_avatar: str | None


class GuestPlayerResponse(ApiModel):
    id: str
    name: str
    avatar: str | None
    is_guest: bool
    created_at: datetime


class DeckSeasonBadge(ApiModel):
    season: int
    award_type: AwardType
    placement: int


class PlayerDeckStats(ApiModel):
    deck_id: str
    deck_name: str
    commander: str
    commander_image_url: str | None
    colors: list[str]
    disabled: bool
    games_played: int
    wins: int
    losses: int
    win_rate: int | float  # Percentage; an int 0 when the deck has no games
    season_badges: list[DeckSeasonBadge]
    has_decklist: bool  # A linked list this viewer may open
    has_deck_stats: bool  # A linked list exists (stats and bracket show even when hidden)


class PlayerDetailSeason(ApiModel):
    number: int
    label: str
    quarter_label: str
    start: date
    end: date
    is_current: bool
    is_complete: bool
    days_remaining: int


class PlayerDetailResponse(ApiModel):
    player_id: str
    player_name: str
    avatar: str | None
    picture: str | None
    custom_avatar: str | None
    rank: int | None
    total_games: int
    wins: int
    losses: int
    win_rate: int | float  # Percentage; an int 0 when the player has no games
    active_decks: int
    member_since: datetime
    favorite_single_color: str | None
    favorite_color_combo: list[str] | None
    decks: list[PlayerDeckStats]
    season: PlayerDetailSeason | None
    season_elo: int | None
    season_peak_elo: int | None


class EventPlacement(ApiModel):
    event_id: str
    event_name: str
    event_type: str  # "tournament" | "draft" by convention; not validated on write
    event_date: date | None
    placement: int
    total_points: int
    custom_image: str | None
    set_icon_svg_uri: str | None
