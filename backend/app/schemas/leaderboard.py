"""Response models for leaderboard endpoints (player/deck standings, dashboard stats)."""
from datetime import date
from typing import Literal, Optional

from app.schemas.base import ApiModel
from app.schemas.seasons import SeasonBadge, SeasonResponse

PodBalanceStatus = Literal["Healthy", "Uneven", "Dominated"]


class PlayerLeaderboardEntry(ApiModel):
    """One row of compute_player_standings() plus season badges."""
    player_id: str
    player_name: str
    avatar: Optional[str]
    picture: Optional[str]
    custom_avatar: Optional[str]
    games_played: int
    wins: int
    losses: int
    win_rate: float  # Percent, 1 decimal
    deck_count: int
    ranked: bool
    elo: Optional[int]
    elo_change: Optional[float]
    season_badges: list[SeasonBadge]


class DeckLeaderboardEntry(ApiModel):
    """One row of compute_deck_standings() plus season badges."""
    deck_id: str
    deck_name: str
    commander: str
    commander_image_url: Optional[str]
    colors: list[str]
    player_id: str
    player_name: str
    player_picture: Optional[str]
    player_custom_avatar: Optional[str]
    games_played: int
    wins: int
    losses: int
    win_rate: float  # Percent, 1 decimal
    ranked: bool
    season_badges: list[SeasonBadge]


class MostGamesPlayer(ApiModel):
    player_name: str
    player_picture: Optional[str]
    player_custom_avatar: Optional[str]
    games_played: int


class MostPlayedDeck(ApiModel):
    deck_name: str
    commander_image_url: Optional[str]
    player_name: str
    player_picture: Optional[str]
    player_custom_avatar: Optional[str]
    games_played: int


class PopularColor(ApiModel):
    color: str
    percentage: float


class PopularIdentity(ApiModel):
    colors: list[str]
    name: str
    count: int
    percentage: float


class EloLeaderCard(ApiModel):
    player_id: str
    player_name: str
    picture: Optional[str]
    custom_avatar: Optional[str]
    elo: int
    games_rated: int


class RisingStarPlayer(ApiModel):
    player_id: str
    player_name: str  # "Unknown" if the player no longer exists
    picture: Optional[str]
    custom_avatar: Optional[str]


class DashboardRisingStar(ApiModel):
    player: RisingStarPlayer
    elo_gain: int
    current_elo: int


class PodBalanceSummary(ApiModel):
    """gini_balance() result."""
    score: int  # 0-100, 100 = perfectly balanced
    status: PodBalanceStatus
    games_analyzed: int
    unique_winners: int


class DashboardStatsResponse(ApiModel):
    total_games: int
    total_players: int
    total_decks: int
    avg_pod_size: float | int  # 0 (int) when there are no games
    current_leader: Optional[PlayerLeaderboardEntry]
    last_game_date: Optional[date]
    most_games_player: Optional[MostGamesPlayer]
    most_played_deck: Optional[MostPlayedDeck]
    most_popular_color: Optional[PopularColor]
    most_popular_identity: Optional[PopularIdentity]
    elo_leader: Optional[EloLeaderCard]
    rising_star: Optional[DashboardRisingStar]
    pod_balance: Optional[PodBalanceSummary]
    season: Optional[SeasonResponse]  # Null = all time


class SeasonStandingsResponse(ApiModel):
    """GET /seasons/{n}/standings/ (here because it embeds leaderboard rows)."""
    season: SeasonResponse
    total_games: int
    players: list[PlayerLeaderboardEntry]
    decks: list[DeckLeaderboardEntry]
