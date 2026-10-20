"""Response models for the events router"""
from datetime import date, datetime
from typing import Literal

from app.schemas.base import ApiModel

EventStatus = Literal["setup", "active", "completed", "cancelled"]
RoundStatus = Literal["pending", "in_progress", "completed"]
PodMatchStatus = Literal["pending", "in_progress", "completed"]


class EventDraftSet(ApiModel):
    code: str
    name: str
    icon_svg_uri: str


class EventDraftDeck(ApiModel):
    player_id: str
    name: str
    colors: list[str]
    commander: str | None
    commander_image_url: str | None


class EventPlayerEntry(ApiModel):
    player_id: str
    player_name: str
    avatar: str | None


class EventPlayerDeck(ApiModel):
    deck_name: str
    commander_image_url: str
    colors: list[str]


class EventLivePlayerState(ApiModel):
    player_id: str
    life: int
    eliminated: bool
    eliminated_by_player_id: str | None
    elimination_type: str | None  # "kill" | "scoop", but stored as sent by the host's phone


class EventLiveGameState(ApiModel):
    elapsed_seconds: int
    updated_at: datetime
    player_states: dict[str, EventLivePlayerState]


class EventPodAssignment(ApiModel):
    pod_index: int
    player_ids: list[str]
    match_id: str | None
    match_status: PodMatchStatus
    player_decks: dict[str, EventPlayerDeck]
    live_game_state: EventLiveGameState | None


class EventRoundResult(ApiModel):
    player_id: str
    placement_points: int
    kill_points: int
    alt_win_points: int
    scoop_penalty: int
    total: int


class EventRound(ApiModel):
    round_number: int
    pods: list[EventPodAssignment]
    results: list[EventRoundResult]
    status: RoundStatus


class EventStandingsEntry(ApiModel):
    player_id: str
    player_name: str
    total_points: int
    wins: int
    kills: int
    round_points: list[int]


class EventResponse(ApiModel):
    """A tournament or draft event (serialize_event)"""
    id: str
    name: str
    event_type: str  # "tournament" | "draft"
    pod_id: str
    creator_id: str
    custom_image: str | None
    game_mode: str | None  # "commander" | "limited" for drafts
    sets: list[EventDraftSet]
    draft_decks: list[EventDraftDeck]
    player_count: int
    round_count: int
    players: list[EventPlayerEntry]
    status: EventStatus
    current_round: int
    rounds: list[EventRound]
    standings: list[EventStandingsEntry]
    event_date: date
    created_at: datetime
    completed_at: datetime | None


class OrganizerActiveEvent(ApiModel):
    event_id: str
    event_name: str
    status: EventStatus


class BusyPlayersResponse(ApiModel):
    busy_player_ids: list[str]
    busy_player_events: dict[str, str]  # player_id -> event name
    organizer_active_event: OrganizerActiveEvent | None


class SetSearchResult(ApiModel):
    code: str
    name: str
    icon_svg_uri: str
    released_at: str  # "YYYY-MM-DD", or "" when Scryfall has none


class StartPodMatchResponse(ApiModel):
    event_id: str
    event_round: int
    pod_index: int
    player_ids: list[str]


class CancelPodMatchResponse(ApiModel):
    status: Literal["cancelled"]
    pod_index: int


class SetPodDeckResponse(ApiModel):
    status: Literal["ok"]
    player_id: str
    deck_name: str


class EventStatusOk(ApiModel):
    status: Literal["ok"]
