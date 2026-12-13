"""Response models for /api/auth"""
from datetime import date, datetime
from typing import Literal

from app.models.season import AwardType
from app.schemas.base import ApiModel


class LoginPlayer(ApiModel):
    id: str
    name: str
    email: str | None
    avatar: str | None
    picture: str | None


class TokenPairResponse(ApiModel):
    access_token: str
    refresh_token: str
    token_type: Literal["bearer"]
    expires_in: int  # Access token lifetime in seconds


class LoginResponse(TokenPairResponse):
    player: LoginPlayer


class ProfileResponse(ApiModel):
    """The current player as returned by PUT /profile"""
    id: str
    name: str
    email: str | None
    avatar: str | None
    picture: str | None
    custom_avatar: str | None
    kill_messages: list[str]
    deck_ids: list[str]
    is_superuser: bool
    created_at: datetime


class MeResponse(ApiModel):
    """The current player as returned by GET /me"""
    id: str
    name: str
    email: str | None
    avatar: str | None
    picture: str | None
    custom_avatar: str | None
    kill_messages: list[str]
    deck_ids: list[str]
    is_superuser: bool
    pod_ids: list[str]
    current_pod_id: str | None
    discord_username: str | None = None
    dice: str | None = None
    has_plus: bool = False
    created_at: datetime


class DiceResponse(ApiModel):
    dice: str


class LogoutResponse(ApiModel):
    message: str


class SwitchPodResponse(ApiModel):
    message: str
    current_pod_id: str
    pod_name: str


# --- Account export (GET /me/export): raw dumps of every stored record ---

class ExportProfile(ApiModel):
    id: str
    name: str
    avatar: str | None
    deck_ids: list[str]
    email: str | None
    google_id: str | None
    picture: str | None
    apple_id: str | None
    discord_id: str | None
    discord_username: str | None
    custom_avatar: str | None
    kill_messages: list[str]
    dice: str | None = None
    is_superuser: bool
    is_guest: bool
    deleted_at: datetime | None
    pod_ids: list[str]
    current_pod_id: str | None
    seen_season_recaps: list[str]
    created_at: datetime


class ExportPod(ApiModel):
    id: str
    name: str
    is_admin: bool


class ExportDeck(ApiModel):
    id: str
    name: str
    player_id: str
    commander: str
    commander_image_url: str | None
    colors: list[str]
    disabled: bool
    is_quick_deck: bool
    created_by_player_id: str | None
    dice: str | None = None
    created_at: datetime


class ExportMatchPlayer(ApiModel):
    player_id: str
    player_name: str
    deck_id: str
    deck_name: str
    deck_colors: list[str]
    elimination_order: int | None
    is_winner: bool
    eliminated_by_player_id: str | None
    elimination_type: str | None
    is_alt_win: bool
    borrowed_from_player_id: str | None
    borrowed_from_player_name: str | None
    turn_seconds: int | None = None
    turns: int | None = None


class ExportMatch(ApiModel):
    id: str
    players: list[ExportMatchPlayer]
    winner_player_id: str
    winner_deck_id: str
    pod_id: str | None
    match_date: date
    duration_seconds: int | None
    first_player_position: int | None
    event_id: str | None
    event_round: int | None
    game_mode: str | None
    started_at: datetime | None
    game_night_id: str | None
    created_at: datetime


class ExportEloRating(ApiModel):
    id: str
    player_id: str
    pod_id: str
    current_elo: float
    peak_elo: float
    lowest_elo: float
    games_rated: int
    last_elo_change: float
    last_updated: datetime
    created_at: datetime


class ExportEloHistoryEntry(ApiModel):
    id: str
    player_id: str
    pod_id: str
    match_id: str
    elo_before: float
    elo_after: float
    elo_change: float
    timestamp: datetime


class ExportSeasonAward(ApiModel):
    id: str
    pod_id: str
    season: int
    award_type: AwardType
    placement: int
    player_id: str
    player_name: str
    player_picture: str | None
    player_custom_avatar: str | None
    deck_id: str | None
    deck_name: str | None
    commander: str | None
    commander_image_url: str | None
    colors: list[str]
    stats: dict[str, int | float | None]
    awarded_at: datetime


class ExportEvent(ApiModel):
    id: str
    name: str
    event_date: date
    status: str


class AccountExportResponse(ApiModel):
    exported_at: datetime
    profile: ExportProfile
    pods: list[ExportPod]
    decks: list[ExportDeck]
    matches: list[ExportMatch]
    elo_ratings: list[ExportEloRating]
    elo_history: list[ExportEloHistoryEntry]
    season_awards: list[ExportSeasonAward]
    events: list[ExportEvent]
