import logging
import re
from fastapi import APIRouter, HTTPException, status, Depends, Query
from beanie import PydanticObjectId
from typing import Dict, Any, Optional, List
from pydantic import BaseModel

from app.models.player import Player, Deck
from app.models.match import Match
from app.routers.admin import can_edit_player
from app.routers.auth import PlayerProfileUpdate
from app.models.pod import Pod
from app.models.event import Event
from app.middleware.auth import get_current_player, get_optional_player, get_superuser
from app.routers.leaderboard import build_player_leaderboard, load_pod_stats_data
from app.schemas.players import (
    EventPlacement,
    GuestPlayerResponse,
    PlayerDetailResponse,
    PlayerSearchResult,
    PlayerSummary,
    PodPlayerResponse,
)
from app.services.pod_data import season_scope_dep
from app.services.season_awards import badges_by_deck
from app.services.decklists.access import linked_deck_ids, viewable_deck_ids
from app.services.seasons import SeasonScope, season_to_dict, season_today
from app.services.power import pod_power

logger = logging.getLogger(__name__)


router = APIRouter()


class CreatePlayerRequest(BaseModel):
    """Request body for creating a player (admin only)"""
    name: str
    avatar: Optional[str] = None


@router.get("/", response_model=list[PodPlayerResponse])
async def get_all_players(current_player: Optional[Player] = Depends(get_optional_player)):
    """Get all players in current pod. Returns empty list if no pod context.
    Superusers always see all players regardless of pod membership."""

    # Superusers always see all non-guest players
    if current_player and current_player.is_superuser:
        players = await Player.find(
            {"$or": [{"is_guest": False}, {"is_guest": {"$exists": False}}], "deleted_at": None}
        ).to_list()
    # No auth or no pod — return empty (pod context required)
    elif not current_player or not current_player.current_pod_id:
        players = []
    else:
        # Get pod members
        try:
            pod = await Pod.get(PydanticObjectId(current_player.current_pod_id))
            if pod:
                players = await Player.find(
                    {
                        "$and": [
                            {"_id": {"$in": [PydanticObjectId(mid) for mid in pod.member_ids]}},
                            {"$or": [{"is_guest": False}, {"is_guest": {"$exists": False}}]}
                        ]
                    }
                ).to_list()
            else:
                logger.warning(f"Pod {current_player.current_pod_id} not found for player {current_player.id}")
                players = []
        except Exception as e:
            logger.warning(f"Error fetching pod {current_player.current_pod_id}: {e}")
            players = []

    # Convert _id to id for frontend compatibility
    return [
        {
            "id": str(player.id),
            "name": player.name,
            "avatar": player.avatar,
            "picture": player.picture,
            "custom_avatar": player.custom_avatar,
            "kill_messages": player.kill_messages,
            "dice": player.dice,
            "deck_ids": player.deck_ids,
            "created_at": player.created_at
        }
        for player in players
    ]


@router.get("/search", response_model=list[PlayerSearchResult])
async def search_players(q: str):
    """Search players by name (case-insensitive, excludes guest players)"""
    if not q or len(q.strip()) == 0:
        return []

    # Search for non-guest players whose name contains the query (case-insensitive)
    players = await Player.find(
        {
            "$and": [
                {"name": {"$regex": re.escape(q), "$options": "i"}},
                {"$or": [{"is_guest": False}, {"is_guest": {"$exists": False}}]},
                {"deleted_at": None},
            ]
        }
    ).limit(10).to_list()

    # Return minimal fields for autocomplete
    return [
        {
            "id": str(player.id),
            "name": player.name,
            "avatar": player.avatar,
            "picture": player.picture,
            "custom_avatar": player.custom_avatar,
        }
        for player in players
    ]


@router.get("/{player_id}", response_model=PlayerSummary)
async def get_player(player_id: PydanticObjectId):
    """Get a specific player by ID"""
    player = await Player.get(player_id)
    if not player:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Player not found")
    return {
        "id": str(player.id),
        "name": player.name,
        "avatar": player.avatar,
        "deck_ids": player.deck_ids,
        "created_at": player.created_at
    }


@router.get("/{player_id}/detail", response_model=PlayerDetailResponse)
async def get_player_detail(
    player_id: PydanticObjectId,
    current_player: Optional[Player] = Depends(get_optional_player),
    scope: SeasonScope = Depends(season_scope_dep),
) -> Dict[str, Any]:
    """
    Get detailed player information including rank, stats, and deck performance.

    All-time view counts every match across pods. A season view is scoped to
    the viewer's current pod, ranked by season Elo like the leaderboard.
    """
    # Get the player
    player = await Player.get(player_id)
    if not player:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Player not found")

    # Guest players don't have detail pages
    if player.is_guest:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Guest players do not have detail pages"
        )

    player_id_str = str(player.id)

    season_elo = None
    season_peak_elo = None

    if scope.is_all:
        # Get all matches and players for rank calculation
        all_matches = await Match.find_all().to_list()
        all_players = await Player.find_all().to_list()

        # Calculate rank by comparing with all players
        player_records = []
        for p in all_players:
            p_id = str(p.id)
            p_games = sum(1 for match in all_matches if any(mp.player_id == p_id for mp in match.players))
            p_wins = sum(1 for match in all_matches if match.winner_player_id == p_id)
            p_win_rate = (p_wins / p_games * 100) if p_games > 0 else 0
            player_records.append({
                "player_id": p_id,
                "win_rate": p_win_rate,
                "wins": p_wins
            })

        # Sort by win rate, then wins
        player_records.sort(key=lambda x: (x["win_rate"], x["wins"]), reverse=True)
        rank = next((i + 1 for i, p in enumerate(player_records) if p["player_id"] == player_id_str), None)
    else:
        data = await load_pod_stats_data(current_player, scope)
        all_matches = data.matches
        leaderboard = await build_player_leaderboard(data)
        # Same ordering as the season leaderboard; unranked players (< min games) get no rank
        rank = next(
            (i + 1 for i, e in enumerate(leaderboard) if e["player_id"] == player_id_str and e["ranked"]),
            None,
        )
        state = data.season_elo.get(player_id_str)
        if state and state.games_rated > 0:
            season_elo = round(state.elo)
            season_peak_elo = round(state.peak)

    # Calculate this player's stats
    games_played = sum(1 for match in all_matches if any(p.player_id == player_id_str for p in match.players))
    wins = sum(1 for match in all_matches if match.winner_player_id == player_id_str)
    losses = games_played - wins
    win_rate = (wins / games_played * 100) if games_played > 0 else 0

    # Get player's decks with stats
    player_decks = await Deck.find(Deck.player_id == player_id_str).to_list()
    deck_stats = []

    for deck in player_decks:
        deck_id = str(deck.id)
        deck_games = sum(1 for match in all_matches if any(p.deck_id == deck_id for p in match.players))
        deck_wins = sum(1 for match in all_matches if match.winner_deck_id == deck_id)
        deck_losses = deck_games - deck_wins
        deck_win_rate = (deck_wins / deck_games * 100) if deck_games > 0 else 0

        deck_stats.append({
            "deck_id": deck_id,
            "deck_name": deck.name,
            "commander": deck.commander,
            "commander_image_url": deck.commander_image_url,
            "colors": deck.colors,
            "disabled": deck.disabled,
            "games_played": deck_games,
            "wins": deck_wins,
            "losses": deck_losses,
            "win_rate": round(deck_win_rate, 1)
        })

    # Sort decks by win rate
    deck_stats.sort(key=lambda x: (x["win_rate"], x["wins"]), reverse=True)

    deck_badges = await badges_by_deck([d["deck_id"] for d in deck_stats])
    with_lists = await viewable_deck_ids([d["deck_id"] for d in deck_stats], current_player)
    with_stats = await linked_deck_ids([d["deck_id"] for d in deck_stats])
    for d in deck_stats:
        d["season_badges"] = deck_badges.get(d["deck_id"], [])
        d["has_decklist"] = d["deck_id"] in with_lists
        d["has_deck_stats"] = d["deck_id"] in with_stats

    # Calculate favorite colors (only from enabled decks)
    from collections import Counter

    # Filter out disabled decks for stats calculations
    enabled_decks = [deck for deck in player_decks if not deck.disabled]

    # Count individual colors across enabled decks only
    all_colors = []
    for deck in enabled_decks:
        all_colors.extend(deck.colors)

    color_counts = Counter(all_colors)
    favorite_single_color = color_counts.most_common(1)[0][0] if color_counts else None

    # Count color combinations (sorted tuple of colors) from enabled decks only
    color_combinations = []
    for deck in enabled_decks:
        if deck.colors:
            combo = tuple(sorted(deck.colors))
            color_combinations.append(combo)

    combo_counts = Counter(color_combinations)
    favorite_color_combo = list(combo_counts.most_common(1)[0][0]) if combo_counts else None

    return {
        "player_id": player_id_str,
        "player_name": player.name,
        "avatar": player.avatar,
        "picture": player.picture,
        "custom_avatar": player.custom_avatar,
        "rank": rank,
        "total_games": games_played,
        "wins": wins,
        "losses": losses,
        "win_rate": round(win_rate, 1),
        "active_decks": len(enabled_decks),  # Only count enabled decks
        "member_since": player.created_at,
        "favorite_single_color": favorite_single_color,
        "favorite_color_combo": favorite_color_combo,
        "decks": deck_stats,  # Include all decks (enabled and disabled) with disabled flag
        "season": season_to_dict(scope.season, season_today()) if scope.season else None,
        "season_elo": season_elo,
        "season_peak_elo": season_peak_elo,
    }


@router.get("/{player_id}/event-placements", response_model=list[EventPlacement])
async def get_player_event_placements(
    player_id: PydanticObjectId,
    pod_id: Optional[str] = Query(None),
) -> List[Dict[str, Any]]:
    """Get events where the player placed 1st, 2nd, or 3rd"""
    player = await Player.get(player_id)
    if not player:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Player not found")

    player_id_str = str(player.id)

    # Query completed events, optionally filtered by pod
    query = {"status": "completed"}
    if pod_id:
        query["pod_id"] = pod_id

    events = await Event.find(query).to_list()

    placements = []
    for event in events:
        if not event.standings:
            continue

        # Sort standings by total_points descending to derive placement
        sorted_standings = sorted(event.standings, key=lambda s: s.total_points, reverse=True)

        for rank, entry in enumerate(sorted_standings[:3], start=1):
            if entry.player_id == player_id_str:
                placement_data: Dict[str, Any] = {
                    "event_id": str(event.id),
                    "event_name": event.name,
                    "event_type": event.event_type,
                    "event_date": event.event_date.isoformat() if event.event_date else None,
                    "placement": rank,
                    "total_points": entry.total_points,
                    "custom_image": event.custom_image,
                    "set_icon_svg_uri": event.sets[0].icon_svg_uri if event.sets else None,
                }
                placements.append(placement_data)
                break

    # Sort by date descending (most recent first)
    placements.sort(key=lambda p: p["event_date"] or "", reverse=True)

    return placements


@router.post("/", status_code=status.HTTP_201_CREATED, response_model=PlayerSummary)
async def create_player(
    request: CreatePlayerRequest,
    _: Player = Depends(get_superuser),
):
    """Create a new player (superuser only)"""
    player = Player(name=request.name, avatar=request.avatar)
    await player.insert()
    return {
        "id": str(player.id),
        "name": player.name,
        "avatar": player.avatar,
        "deck_ids": player.deck_ids,
        "created_at": player.created_at
    }


@router.post("/guest", status_code=status.HTTP_201_CREATED, response_model=GuestPlayerResponse)
async def create_guest_player(name: str):
    """Create a guest player for one-time match tracking"""
    guest = Player(
        name=name,
        avatar="",
        deck_ids=[],
        is_guest=True
    )
    await guest.insert()
    return {
        "id": str(guest.id),
        "name": guest.name,
        "avatar": guest.avatar,
        "is_guest": guest.is_guest,
        "created_at": guest.created_at
    }


@router.put("/{player_id}", response_model=PlayerSummary)
async def update_player(
    player_id: PydanticObjectId,
    updated_player: Player,
    current_player: Player = Depends(get_current_player)
):
    """Update a player: your own profile, a guest of a pod you are an admin of, or anyone for a superuser"""
    player = await Player.get(player_id)
    if not player:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Player not found")

    # Yourself, a superuser, or for a guest an admin of a pod the guest played in
    if not await can_edit_player(current_player, player):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only update your own profile"
        )

    # Only what the request sends changes: a field left out stays as it was
    sent = updated_player.model_fields_set
    changes: dict = {Player.name: updated_player.name}
    if "avatar" in sent:
        changes[Player.avatar] = updated_player.avatar
    if "deck_ids" in sent:
        changes[Player.deck_ids] = updated_player.deck_ids
    if "custom_avatar" in sent:
        try:
            custom_avatar = PlayerProfileUpdate.validate_custom_avatar(updated_player.custom_avatar)
        except ValueError as e:
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(e))
        if custom_avatar == "":
            changes[Player.custom_avatar] = None  # "" removes the photo
        elif custom_avatar is not None:
            changes[Player.custom_avatar] = custom_avatar
    await player.set(changes)
    pod_power.clear()  # names in the power rankings
    return {
        "id": str(player.id),
        "name": player.name,
        "avatar": player.avatar,
        "deck_ids": player.deck_ids,
        "created_at": player.created_at
    }


@router.delete("/{player_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_player(
    player_id: PydanticObjectId,
    _: Player = Depends(get_superuser),
):
    """Delete a player (superuser only)"""
    player = await Player.get(player_id)
    if not player:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Player not found")

    await player.delete()
