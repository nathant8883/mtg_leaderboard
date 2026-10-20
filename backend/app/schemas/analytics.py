"""Response models for analytics endpoints (Elo, pod balance, rising star, kingmaker)."""
from typing import Literal, Optional

from app.schemas.base import ApiModel
from app.schemas.leaderboard import EloLeaderCard, PodBalanceStatus, RisingStarPlayer


class EloLeaderboardEntry(ApiModel):
    rank: int
    player_id: str
    player_name: str
    picture: Optional[str]
    custom_avatar: Optional[str]
    elo: int
    peak_elo: int
    games_rated: int
    last_change: float


class DominantPlayer(ApiModel):
    player_id: str
    player_name: str
    wins: int
    win_rate: float


class PodBalanceDetails(ApiModel):
    """
    Which keys are present depends on the outcome: empty (no pod / no wins),
    games_analyzed + min_required (too few games), or the full analysis.
    Absent keys are omitted, not null.
    """
    games_analyzed: Optional[int] = None
    min_required: Optional[int] = None
    gini_coefficient: Optional[float | int] = None  # 0 (int) when there is a single winner
    unique_winners: Optional[int] = None
    dominant_player: Optional[DominantPlayer] = None  # Present (maybe null) in the full analysis


class PodBalanceResponse(ApiModel):
    score: int  # 0-100
    status: PodBalanceStatus | Literal["No pod", "Insufficient data"]
    details: PodBalanceDetails


class RisingStarResponse(ApiModel):
    """
    Either a rising star (player, elo_gain, current_elo, games_in_window) or
    none (player null, elo_gain 0, reason). Absent keys are omitted, not null.
    """
    player: Optional[RisingStarPlayer]
    elo_gain: int
    current_elo: Optional[int] = None
    games_in_window: Optional[int] = None
    reason: Optional[str] = None


class KingmakerEntry(ApiModel):
    player_id: str
    player_name: str  # "Unknown" if the player no longer exists
    picture: Optional[str]
    custom_avatar: Optional[str]
    win_rate_with: float
    win_rate_without: float
    lift_percentage: float
    games_together: int


class KingmakerResponse(ApiModel):
    kingmaker_for: list[KingmakerEntry]
    analyzed_games: int
    reason: Optional[str] = None  # Only present when there is too little history


# GET /analytics/elo/leader returns the same card as the dashboard's Elo leader
EloLeaderResponse = EloLeaderCard
