"""Response models for /api/game-nights"""
from datetime import datetime
from typing import Literal

from app.schemas.base import ApiModel
from app.schemas.matches import MatchResponse

RsvpAnswer = Literal["going", "maybe", "no"]
NightStatus = Literal["upcoming", "live", "over", "wrapped", "cancelled"]


class RsvpResponse(ApiModel):
    player_id: str | None
    discord_user_id: str | None
    display_name: str
    answer: RsvpAnswer
    avatar: str | None  # Picture of a Pod Pal player (custom avatar, then Google picture)
    updated_at: datetime


class WrapupPlayerRef(ApiModel):
    player_id: str
    player_name: str


class NightWinner(WrapupPlayerRef):
    """One game's winner, for the night's strip of art."""
    match_id: str
    deck_name: str
    commander_image_url: str | None


class GameNightResponse(ApiModel):
    id: str
    pod_id: str
    title: str
    starts_at: datetime
    ends_at: datetime
    location: str | None
    notes: str | None
    host_player_id: str | None
    host_name: str | None
    created_by: str | None
    created_from: Literal["app", "discord"]
    status: NightStatus
    rsvps: list[RsvpResponse]
    my_rsvp: RsvpAnswer | None
    game_count: int
    winners: list[NightWinner]  # Each game's winner, in the order the games were played
    mvp: WrapupPlayerRef | None  # The night's winner, once it has games
    discord_url: str | None  # The card in the pod's Discord channel
    cancelled_at: datetime | None
    wrapped_at: datetime | None
    created_at: datetime


class WrapupMoment(ApiModel):
    match_id: str
    seconds: int


class WrapupFastestWin(WrapupMoment):
    player_id: str
    player_name: str
    deck_name: str


class WrapupMvp(WrapupPlayerRef):
    wins: int
    games: int


class WrapupKnockouts(WrapupPlayerRef):
    count: int


class WrapupPlayer(WrapupPlayerRef):
    avatar: str | None  # Their own picture, then Google's
    games: int
    wins: int
    knockouts: int
    scoops: int
    first_bloods: int
    elo_change: float | None


class WrapupDeck(ApiModel):
    deck_id: str
    deck_name: str
    player_id: str
    player_name: str
    colors: list[str]
    games: int
    wins: int
    commander: str | None
    commander_image_url: str | None


class WrapupTurnout(ApiModel):
    going: int
    played: int
    no_shows: list[str]
    walk_ins: list[str]


class WrapupResponse(ApiModel):
    games: int
    table_seconds: int
    longest_game: WrapupMoment | None
    fastest_win: WrapupFastestWin | None
    mvp: WrapupMvp | None
    most_knockouts: WrapupKnockouts | None
    players: list[WrapupPlayer]
    scoops: int
    alt_wins: int
    went_first_games: int
    went_first_wins: int
    decks: list[WrapupDeck]
    winner_colors: dict[str, int]
    turnout: WrapupTurnout


class GameNightDetail(GameNightResponse):
    games: list[MatchResponse]
    wrapup: WrapupResponse | None  # Once the night has games


class PushKeyResponse(ApiModel):
    public_key: str | None


class PushTargetResponse(ApiModel):
    ok: bool
