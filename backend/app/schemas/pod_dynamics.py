"""Response models for the Pod Dynamics router (app/routers/pod_dynamics.py).

Rates computed as `round(x, 1) if n > 0 else 0` come back as an int 0 when
there's no data, so they're typed `int | float` to keep that 0 from turning
into 0.0. Sub-objects that a handler returns as `{}` when there's no data have
all-optional fields; their endpoints use `response_model_exclude_unset=True` so
the empty object stays empty.
"""
from typing import Literal

from app.schemas.base import ApiModel

Archetype = Literal["Assassin", "Kingmaker", "Warlord", "Berserker", "Target", "Survivor", "Table Flipper"]


# --- /elo-history ---

class EloHistoryPoint(ApiModel):
    match_id: str
    elo: int
    change: float
    date: str  # ISO date (season scope) or datetime (all-time)


class EloHistoryResponse(ApiModel):
    history: list[EloHistoryPoint]
    current_elo: int | None  # None only without a pod
    peak_elo: int | None
    lowest_elo: int | None
    games_rated: int


# --- /player-trends ---

class PodSizePerformance(ApiModel):
    games: int
    wins: int
    win_rate: float


class PlacementCount(ApiModel):
    count: int
    percentage: int | float


class FirstPlayerSplit(ApiModel):
    games: int
    wins: int
    win_rate: int | float


class FirstPlayerStats(ApiModel):
    """Empty object when the player has no games"""
    as_first: FirstPlayerSplit | None = None
    not_first: FirstPlayerSplit | None = None


class WinRateTrendPoint(ApiModel):
    game_number: int
    date: str
    win_rate: float


class Consistency(ApiModel):
    """Empty object until the player has 5+ games with placement data"""
    average_placement: float | None = None
    standard_deviation: float | None = None
    label: Literal["Very Consistent", "Consistent", "Average", "Volatile"] | None = None
    games_analyzed: int | None = None


class PlayerTrendsResponse(ApiModel):
    pod_size_performance: dict[str, PodSizePerformance]  # keyed by pod size ("3".."6")
    placement_distribution: dict[str, PlacementCount]  # keyed by placement ("1".."6")
    first_player_stats: FirstPlayerStats
    win_rate_trend: list[WinRateTrendPoint]
    consistency: Consistency
    total_games: int
    games_with_placement_data: int | None = None  # Omitted when the player has no games


# --- /overview ---

class PodDynamicsOverview(ApiModel):
    total_games: int
    unique_winners: int
    avg_duration_minutes: float | None
    pod_balance_score: int | None


# --- /matchups ---

class MatchupPlayer(ApiModel):
    id: str
    name: str


class MatchupRecord(ApiModel):
    wins: int
    losses: int
    games: int
    win_rate: int | float


class MatchupsResponse(ApiModel):
    players: list[MatchupPlayer]
    matchups: dict[str, dict[str, MatchupRecord]]  # matchups[player_id][opponent_id]


# --- /games-together ---

class GamesTogetherPartner(ApiModel):
    player_id: str
    player_name: str
    avatar: str | None
    games_together: int
    my_wins: int
    their_wins: int
    my_win_rate: int | float
    their_win_rate: int | float


class GamesTogetherResponse(ApiModel):
    total_games: int
    partners: list[GamesTogetherPartner]
    most_played_with: GamesTogetherPartner | None
    best_partner: GamesTogetherPartner | None
    nemesis: GamesTogetherPartner | None


# --- /deck-stats ---

class CommanderStats(ApiModel):
    deck_id: str
    name: str
    games: int
    wins: int
    win_rate: int | float
    tier: Literal["S", "A", "B", "C", "D", "?"]
    pilot: float | None
    players: list[str]
    colors: list[str]


class PodPlayerDeckStats(ApiModel):
    deck_id: str
    name: str
    colors: list[str]
    games: int
    wins: int
    win_rate: int | float


class DeckStatsResponse(ApiModel):
    commanders: list[CommanderStats]
    player_decks: list[PodPlayerDeckStats]
    total_games: int


# --- /color-stats ---

class ColorRecord(ApiModel):
    games: int
    wins: int
    win_rate: int | float


class MetaShare(ApiModel):
    count: int
    percentage: int | float


class ColorStatsResponse(ApiModel):
    by_color: dict[str, ColorRecord]  # keyed by W/U/B/R/G
    by_color_count: dict[str, ColorRecord]  # keyed by "Colorless", "Mono", "2-Color", ...
    meta_composition: dict[str, MetaShare]  # keyed by sorted color identity ("C" = colorless)
    total_games: int


# --- /insights ---

class Insight(ApiModel):
    type: Literal["streak", "cold_streak", "rising", "underdog", "dominant", "rivalry", "duration"]
    icon: Literal["flame", "snowflake", "trending-up", "star", "crown", "swords", "clock", "zap"]
    title: str
    description: str
    priority: int


class PodHealth(ApiModel):
    """Empty object when the pod has no games"""
    variety_score: int | None = None
    unique_winners_recent: int | None = None
    unique_winners_total: int | None = None
    total_players: int | None = None
    underdog_wins_recent: int | None = None
    games_analyzed: int | None = None


class InsightsResponse(ApiModel):
    insights: list[Insight]
    pod_health: PodHealth


# --- /calendar ---

class CalendarDay(ApiModel):
    date: str  # YYYY-MM-DD
    count: int
    weekday: int  # 0 = Monday
    month: int


class CalendarStats(ApiModel):
    """Empty object when the pod has no games"""
    total_days_played: int | None = None
    total_games: int | None = None
    best_weekday: Literal["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] | None = None
    best_weekday_count: int | None = None
    longest_gap_days: int | None = None
    days_since_last_game: int | None = None
    busiest_month: str | None = None  # YYYY-MM
    busiest_month_count: int | None = None
    avg_games_per_play_day: int | float | None = None


class CalendarResponse(ApiModel):
    calendar: list[CalendarDay]
    stats: CalendarStats


# --- /elimination-stats ---

class EliminationPlayerStats(ApiModel):
    player_id: str
    player_name: str
    avatar: str | None
    total_kills: int
    kill_rate: float
    max_kills_in_game: int
    total_deaths: int
    times_scooped: int
    times_killed: int
    scoop_rate: int | float
    average_placement: int | float  # 0 when no placement data
    games_with_placement: int
    first_place: int
    second_place: int
    third_place: int
    fourth_plus: int
    games_played: int
    kills_in_losses: int
    archetype: Archetype


class HuntingPair(ApiModel):
    hunter_id: str
    hunter_name: str
    hunter_avatar: str | None
    prey_id: str
    prey_name: str
    prey_avatar: str | None
    hunter_kills: int
    prey_kills: int
    kill_ratio: float
    games_together: int
    label: Literal["Arch-Nemesis", "Nemesis"] | None


class EliminationStatsResponse(ApiModel):
    kill_leaders: list[EliminationPlayerStats]
    scoop_leaders: list[EliminationPlayerStats]
    placement_leaders: list[EliminationPlayerStats]
    hunting_pairs: list[HuntingPair]
    total_kills: int
    total_scoops: int
    total_games_with_elimination_data: int
    scoop_rate_pod: int | float
    avg_kills_per_game: int | float
