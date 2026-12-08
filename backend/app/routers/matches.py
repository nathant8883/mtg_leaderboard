from typing import Any
from fastapi import APIRouter, HTTPException, status, Depends
from beanie import PydanticObjectId
from pydantic import BaseModel
from datetime import date, datetime
from typing import Optional

from app.models.match import Match, MatchPlayer
from app.models.player import Player, Deck
from app.models.pod import Pod
from app.models.analytics import EloHistoryEntry
from app.middleware.auth import get_current_player, get_optional_player
from app.schemas.matches import MatchResponse
from app.services.elo_service import process_match_elo, recalculate_pod_elo
from app.services.season_awards import mark_season_stale
from app.services.game_nights.linking import night_for_match, game_night_changed
from app.services.seasons import season_number_for_date

router = APIRouter()


class CreateMatchRequest(BaseModel):
    """Request body for creating a match"""
    player_deck_pairs: list[dict[str, Any]]  # [{"player_id": "...", "deck_id": "...", "borrowed_from_player_id"?: "...", "is_alt_win"?: bool}, ...]
    winner_player_id: str
    winner_deck_id: str
    match_date: date
    duration_seconds: int | None = None  # Game duration in seconds
    first_player_position: int | None = None  # Index of player who went first (0-based position in players list)
    elimination_orders: dict[str, int] | None = None  # Maps player_id to placement (1=winner, 2=2nd, 3=3rd, 4=4th)
    elimination_details: dict[str, dict] | None = None  # Maps player_id to {eliminated_by_player_id?, elimination_type}
    started_at: datetime | None = None  # When the game started; places it in the pod's game night


class UpdateMatchRequest(BaseModel):
    """Request body for updating a match.

    A seat may carry "borrowed_from_player_id" (a player id, or null for the player's own deck)
    and "is_alt_win" (bool). What a request leaves out is kept from the match as it was: the
    knockout order and details, each seat's borrow and the alt win mark.
    """
    player_deck_pairs: list[dict[str, Any]] | None = None
    winner_player_id: str | None = None
    winner_deck_id: str | None = None
    match_date: date | None = None
    duration_seconds: int | None = None
    first_player_position: int | None = None
    elimination_orders: dict[str, int] | None = None
    elimination_details: dict[str, dict] | None = None  # Maps player_id to {eliminated_by_player_id?, elimination_type}
    pod_id: str | None = None  # Moves the game to this pod


async def serialize_matches(matches: list[Match]) -> list[dict]:
    """Serialize matches with id instead of _id, joining each seat's commander
    art and Elo change in two batched queries (not one per player)"""
    deck_ids = {PydanticObjectId(p.deck_id) for m in matches for p in m.players if PydanticObjectId.is_valid(p.deck_id)}
    images = {
        str(d.id): d.commander_image_url
        for d in await Deck.find({"_id": {"$in": list(deck_ids)}}).to_list()
    } if deck_ids else {}
    match_ids = [str(m.id) for m in matches]
    elo = {
        (e.match_id, e.player_id): e
        for e in await EloHistoryEntry.find({"match_id": {"$in": match_ids}}).to_list()
    } if match_ids else {}

    def seat(match: Match, p: MatchPlayer) -> dict:
        entry = elo.get((str(match.id), p.player_id))
        return {
            "player_id": p.player_id,
            "player_name": p.player_name,
            "deck_id": p.deck_id,
            "deck_name": p.deck_name,
            "deck_colors": p.deck_colors,
            "elimination_order": p.elimination_order,
            "is_winner": p.is_winner,
            "eliminated_by_player_id": p.eliminated_by_player_id,
            "elimination_type": p.elimination_type,
            "is_alt_win": p.is_alt_win,
            "borrowed_from_player_id": p.borrowed_from_player_id,
            "borrowed_from_player_name": p.borrowed_from_player_name,
            "commander_image_url": images.get(p.deck_id),
            "elo_change": entry.elo_change if entry else None,
            "elo_after": entry.elo_after if entry else None,
        }

    return [
        {
            "id": str(match.id),
            "players": [seat(match, p) for p in match.players],
            "winner_player_id": match.winner_player_id,
            "winner_deck_id": match.winner_deck_id,
            "pod_id": match.pod_id,
            "event_id": match.event_id,
            "event_round": match.event_round,
            "game_night_id": match.game_night_id,
            "match_date": match.match_date.isoformat(),
            "duration_seconds": match.duration_seconds,
            "first_player_position": match.first_player_position,
            "started_at": match.started_at.isoformat() if match.started_at else None,
            "created_at": match.created_at.isoformat()
        }
        for match in matches
    ]


async def serialize_match(match: Match) -> dict:
    return (await serialize_matches([match]))[0]


@router.get("/", response_model=list[MatchResponse])
async def get_all_matches(
    limit: int = 50,
    skip: int = 0,
    pod_id: Optional[str] = None,
    current_player: Optional[Player] = Depends(get_optional_player)
):
    """Get all matches from current pod, or from pod_id for one of its members or a superuser.
    Returns empty list if no pod context."""
    if not current_player:
        wanted = None
    elif pod_id:
        wanted = pod_id if current_player.is_superuser or pod_id in current_player.pod_ids else None
    else:
        wanted = current_player.current_pod_id
    if not wanted:
        matches = []
    else:
        matches = await Match.find(
            Match.pod_id == wanted
        ).sort(-Match.match_date, -Match.created_at).skip(skip).limit(limit).to_list()

    return await serialize_matches(matches)


class DeckTotals(BaseModel):
    games: int
    wins: int


class PodTotals(BaseModel):
    games: int
    seasons: int


class AdminTotals(BaseModel):
    decks: dict[str, DeckTotals]
    players: dict[str, int]
    pods: dict[str, PodTotals]


@router.get("/admin-totals", response_model=AdminTotals)
async def get_admin_totals(current_player: Player = Depends(get_current_player)):
    """All-time games (and wins) of each deck, games of each player, and games and seasons played of
    each pod, over every game of the caller's pods (every pod for a superuser): the admin screens'
    counts, without loading every game."""
    scope = {} if current_player.is_superuser else {"pod_id": {"$in": list(current_player.pod_ids)}}
    seats = await Match.aggregate([
        {"$match": scope},
        {"$unwind": "$players"},
        {"$group": {
            "_id": {"deck": "$players.deck_id", "player": "$players.player_id"},
            "games": {"$sum": 1},
            "wins": {"$sum": {"$cond": [{"$or": [
                {"$eq": ["$players.is_winner", True]},
                {"$eq": ["$players.deck_id", "$winner_deck_id"]},
            ]}, 1, 0]}},
        }},
    ]).to_list()
    decks: dict[str, dict[str, int]] = {}
    players: dict[str, int] = {}
    for row in seats:
        deck_id, player_id = row["_id"].get("deck"), row["_id"].get("player")
        if deck_id:
            totals = decks.setdefault(deck_id, {"games": 0, "wins": 0})
            totals["games"] += row["games"]
            totals["wins"] += row["wins"]
        if player_id:
            players[player_id] = players.get(player_id, 0) + row["games"]

    # Games of each pod by quarter; quarters before Season 1 are all the Founder's Season
    quarters = await Match.aggregate([
        {"$match": scope},
        {"$group": {
            "_id": {"pod": "$pod_id", "year": {"$year": "$match_date"}, "month": {"$month": "$match_date"}},
            "games": {"$sum": 1},
        }},
    ]).to_list()
    pods: dict[str, dict[str, Any]] = {}
    for row in quarters:
        pod_id = row["_id"].get("pod")
        if not pod_id:
            continue
        totals = pods.setdefault(pod_id, {"games": 0, "seasons": set()})
        totals["games"] += row["games"]
        totals["seasons"].add(season_number_for_date(date(row["_id"]["year"], row["_id"]["month"], 1)))
    return {
        "decks": decks,
        "players": players,
        "pods": {pod_id: {"games": t["games"], "seasons": len(t["seasons"])} for pod_id, t in pods.items()},
    }


@router.get("/recent", response_model=list[MatchResponse])
async def get_recent_matches(
    limit: int = 10,
    current_player: Optional[Player] = Depends(get_optional_player)
):
    """Get recent matches from current pod. Returns empty list if no pod context."""
    if not current_player or not current_player.current_pod_id:
        matches = []
    else:
        matches = await Match.find(
            Match.pod_id == current_player.current_pod_id
        ).sort(-Match.match_date, -Match.created_at).limit(limit).to_list()

    return await serialize_matches(matches)


@router.get("/{match_id}", response_model=MatchResponse)
async def get_match(match_id: PydanticObjectId):
    """Get a specific match by ID"""
    match = await Match.get(match_id)
    if not match:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Match not found")
    return await serialize_match(match)


@router.post("/", status_code=status.HTTP_201_CREATED, response_model=MatchResponse)
async def create_match(
    request: CreateMatchRequest,
    current_player: Optional[Player] = Depends(get_optional_player)
):
    """
    Create a new match with player and deck data.

    Fetches player names and deck names from the database to store
    as snapshots in the match record. If authenticated, validates all
    players are in the same pod and assigns match to that pod.
    """
    # Validate player count
    if len(request.player_deck_pairs) < 2:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Match must have at least 2 players"
        )
    if len(request.player_deck_pairs) > 6:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Match cannot have more than 6 players"
        )

    # Build MatchPlayer objects with snapshot data
    match_players = []
    player_ids = []

    for pair in request.player_deck_pairs:
        player_id = str(pair["player_id"])
        deck_id = str(pair["deck_id"])
        borrowed_from_player_id = pair.get("borrowed_from_player_id") or None
        player_ids.append(player_id)

        # Fetch player and deck data
        player = await Player.get(PydanticObjectId(player_id))
        if not player:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Player {player_id} not found"
            )

        # Draft decks use a "draft-<playerId>" format and don't exist in the DB
        is_draft_deck = deck_id.startswith("draft-")
        if is_draft_deck:
            deck_name = "Draft Deck"
            deck_colors: list[str] = []
        else:
            deck = await Deck.get(PydanticObjectId(deck_id))
            if not deck:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail=f"Deck {deck_id} not found"
                )
            deck_name = deck.name
            deck_colors = deck.colors or []

        # If borrowing, snapshot the lender's name
        borrowed_from_player_name = None
        if borrowed_from_player_id:
            lender = await Player.get(PydanticObjectId(borrowed_from_player_id))
            borrowed_from_player_name = lender.name if lender else "Unknown"

        # Create MatchPlayer with snapshot data
        is_winner = (player_id == request.winner_player_id and deck_id == request.winner_deck_id)
        elimination_order = request.elimination_orders.get(player_id) if request.elimination_orders else None

        # Get elimination details for this player (who killed them / did they scoop)
        elim_detail = request.elimination_details.get(player_id, {}) if request.elimination_details else {}

        match_players.append(MatchPlayer(
            player_id=player_id,
            player_name=player.name,
            deck_id=deck_id,
            deck_name=deck_name,
            deck_colors=deck_colors,
            elimination_order=elimination_order,  # Player placement (1=winner, 2=2nd, etc.)
            is_winner=is_winner,
            eliminated_by_player_id=elim_detail.get('eliminated_by_player_id'),
            elimination_type=elim_detail.get('elimination_type'),
            is_alt_win=bool(pair.get("is_alt_win")) and is_winner,
            borrowed_from_player_id=borrowed_from_player_id,
            borrowed_from_player_name=borrowed_from_player_name,
        ))

    # Validate winner is in the match
    if request.winner_player_id not in player_ids:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Winner must be one of the players in the match"
        )

    # Pod validation and assignment
    match_pod_id = None
    if current_player and current_player.current_pod_id:
        # Validate all players are in the same pod
        try:
            pod = await Pod.get(PydanticObjectId(current_player.current_pod_id))
            if pod:
                # Check if all players are members of the current pod
                for player_id in player_ids:
                    if player_id not in pod.member_ids:
                        raise HTTPException(
                            status_code=status.HTTP_400_BAD_REQUEST,
                            detail=f"All players must be members of the current pod"
                        )
                match_pod_id = current_player.current_pod_id
        except HTTPException:
            raise  # Re-raise validation errors
        except Exception:
            pass  # Silently fail pod validation if pod doesn't exist

    # Create and save match
    match = Match(
        players=match_players,
        winner_player_id=request.winner_player_id,
        winner_deck_id=request.winner_deck_id,
        pod_id=match_pod_id,
        match_date=request.match_date,
        duration_seconds=request.duration_seconds,
        first_player_position=request.first_player_position,
        started_at=request.started_at,
    )
    if match.pod_id:
        match.game_night_id = await night_for_match(match)

    await match.insert()

    # Process Elo ratings for this match
    if match.pod_id:
        await process_match_elo(match)
        # Late/offline-synced matches can land in an already-finished season
        await mark_season_stale(match.pod_id, [match.match_date])

    if match.game_night_id:
        await game_night_changed(match.game_night_id)

    # Return serialized match
    return await serialize_match(match)


async def require_match_admin(match: Match, current_player: Player) -> None:
    """Only superusers or admins of the match's pod may edit or delete it"""
    if current_player.is_superuser:
        return
    if match.pod_id:
        pod = await Pod.get(PydanticObjectId(match.pod_id))
        player_id = str(current_player.id)
        if pod and (pod.creator_id == player_id or player_id in pod.admin_ids):
            return
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Only pod admins can modify this match",
    )


@router.put("/{match_id}", response_model=MatchResponse)
async def update_match(
    match_id: PydanticObjectId,
    request: UpdateMatchRequest,
    current_player: Player = Depends(get_current_player),
):
    """
    Update an existing match.

    Re-fetches player and deck data to ensure snapshots are current.
    """
    match = await Match.get(match_id)
    if not match:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Match not found")
    await require_match_admin(match, current_player)

    # Captured before edits so moving a match between seasons or pods refreshes both
    original_match_date = match.match_date
    original_pod_id = match.pod_id

    # Move to another pod: the editor must be able to edit games there too
    if request.pod_id is not None and request.pod_id != match.pod_id:
        pod = await Pod.get(PydanticObjectId(request.pod_id)) if PydanticObjectId.is_valid(request.pod_id) else None
        if not pod:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pod not found")
        await require_match_admin(Match.model_construct(pod_id=request.pod_id), current_player)
        match.pod_id = request.pod_id

    # Update match date if provided
    if request.match_date is not None:
        match.match_date = request.match_date

    # Update duration if provided
    if request.duration_seconds is not None:
        match.duration_seconds = request.duration_seconds

    # Update first player position if provided
    if request.first_player_position is not None:
        match.first_player_position = request.first_player_position

    # Update player/deck pairs if provided
    if request.player_deck_pairs is not None:
        # Validate player count
        if len(request.player_deck_pairs) < 2:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Match must have at least 2 players"
            )
        if len(request.player_deck_pairs) > 6:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Match cannot have more than 6 players"
            )

        # Build new MatchPlayer objects with fresh snapshot data
        match_players = []
        player_ids = []

        # Use updated winner IDs if provided, otherwise use existing
        winner_player_id = request.winner_player_id if request.winner_player_id is not None else match.winner_player_id
        winner_deck_id = request.winner_deck_id if request.winner_deck_id is not None else match.winner_deck_id

        # The match as it was, seat by player, for whatever the request leaves out
        before = {p.player_id: p for p in match.players}
        seated = {str(pair["player_id"]) for pair in request.player_deck_pairs}
        # A new winner swaps places with the old one, unless the request sends the places
        old_winner = before.get(match.winner_player_id)
        new_winner = before.get(winner_player_id)
        swap = {}
        if old_winner and new_winner and old_winner is not new_winner:
            swap = {
                old_winner.player_id: new_winner.elimination_order,
                new_winner.player_id: old_winner.elimination_order,
            }

        for pair in request.player_deck_pairs:
            player_id = str(pair["player_id"])
            deck_id = str(pair["deck_id"])
            player_ids.append(player_id)
            prev = before.get(player_id)

            # Fetch player and deck data
            player = await Player.get(PydanticObjectId(player_id))
            if not player:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail=f"Player {player_id} not found"
                )

            # Draft decks use a "draft-<playerId>" format and don't exist in the DB
            if deck_id.startswith("draft-"):
                deck_name = prev.deck_name if prev and prev.deck_id == deck_id else "Draft Deck"
                deck_colors = (prev.deck_colors if prev and prev.deck_id == deck_id else []) or []
            else:
                deck = await Deck.get(PydanticObjectId(deck_id))
                if not deck:
                    raise HTTPException(
                        status_code=status.HTTP_404_NOT_FOUND,
                        detail=f"Deck {deck_id} not found"
                    )
                deck_name = deck.name
                deck_colors = deck.colors or []

            # Borrow: as sent, otherwise kept while the seat plays the same deck
            if "borrowed_from_player_id" in pair:
                borrowed_from_player_id = pair.get("borrowed_from_player_id") or None
                if borrowed_from_player_id and prev and prev.borrowed_from_player_id == borrowed_from_player_id:
                    borrowed_from_player_name = prev.borrowed_from_player_name
                elif borrowed_from_player_id:
                    lender = await Player.get(PydanticObjectId(borrowed_from_player_id))
                    borrowed_from_player_name = lender.name if lender else "Unknown"
                else:
                    borrowed_from_player_name = None
            elif prev and prev.deck_id == deck_id:
                borrowed_from_player_id, borrowed_from_player_name = prev.borrowed_from_player_id, prev.borrowed_from_player_name
            else:
                borrowed_from_player_id, borrowed_from_player_name = None, None

            is_winner = (player_id == winner_player_id and deck_id == winner_deck_id)

            # Knockout order and details: as sent, otherwise as they were
            if request.elimination_orders is not None:
                elimination_order = request.elimination_orders.get(player_id)
            elif player_id in swap:
                elimination_order = swap[player_id]
            else:
                elimination_order = prev.elimination_order if prev else None
            if request.elimination_details is not None:
                elim_detail = request.elimination_details.get(player_id, {})
                eliminated_by_player_id = elim_detail.get('eliminated_by_player_id')
                elimination_type = elim_detail.get('elimination_type')
            elif player_id == winner_player_id or player_id in swap:
                # The winner did not go out; how the old winner went out is not known
                eliminated_by_player_id, elimination_type = None, None
            elif prev:
                # A knockout by someone no longer in the game goes with them
                eliminated_by_player_id = prev.eliminated_by_player_id if prev.eliminated_by_player_id in seated else None
                elimination_type = prev.elimination_type if prev.elimination_type != 'kill' or eliminated_by_player_id else None
            else:
                eliminated_by_player_id, elimination_type = None, None

            # Alt win: as sent, otherwise kept on a winner who was already the winner
            if "is_alt_win" in pair:
                is_alt_win = bool(pair.get("is_alt_win")) and is_winner
            else:
                is_alt_win = bool(prev and prev.is_alt_win and prev.is_winner and is_winner)

            match_players.append(MatchPlayer(
                player_id=player_id,
                player_name=player.name,
                deck_id=deck_id,
                deck_name=deck_name,
                deck_colors=deck_colors,
                elimination_order=elimination_order,
                is_winner=is_winner,
                eliminated_by_player_id=eliminated_by_player_id,
                elimination_type=elimination_type,
                is_alt_win=is_alt_win,
                borrowed_from_player_id=borrowed_from_player_id,
                borrowed_from_player_name=borrowed_from_player_name,
            ))

        # Validate winner is in the match
        if winner_player_id not in player_ids:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Winner must be one of the players in the match"
            )

        # Update match fields
        match.players = match_players
        match.winner_player_id = winner_player_id
        match.winner_deck_id = winner_deck_id

    elif request.winner_player_id is not None or request.winner_deck_id is not None:
        # Only updating winner without changing players
        winner_player_id = request.winner_player_id if request.winner_player_id is not None else match.winner_player_id
        winner_deck_id = request.winner_deck_id if request.winner_deck_id is not None else match.winner_deck_id

        # Validate winner is in the match
        player_ids = [p.player_id for p in match.players]
        if winner_player_id not in player_ids:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Winner must be one of the players in the match"
            )

        # A new winner swaps places with the old one; the old winner's alt win goes
        old_winner = next((p for p in match.players if p.player_id == match.winner_player_id), None)
        new_winner = next((p for p in match.players if p.player_id == winner_player_id), None)
        if old_winner and new_winner and old_winner is not new_winner:
            old_winner.elimination_order, new_winner.elimination_order = new_winner.elimination_order, old_winner.elimination_order
            new_winner.eliminated_by_player_id, new_winner.elimination_type = None, None
            old_winner.is_alt_win = False

        # Update winner info and is_winner flags
        match.winner_player_id = winner_player_id
        match.winner_deck_id = winner_deck_id
        for player in match.players:
            player.is_winner = (player.player_id == winner_player_id and player.deck_id == winner_deck_id)

    # A game moved to another pod leaves its night for that pod's
    original_night_id = match.game_night_id
    if match.pod_id != original_pod_id:
        match.game_night_id = await night_for_match(match) if match.pod_id else None

    # Save the updated match
    await match.save()

    # Recalculate Elo for the pod since match was modified (both pods when it moved)
    for pod_id in dict.fromkeys(p for p in (original_pod_id, match.pod_id) if p):
        await recalculate_pod_elo(pod_id)
        await mark_season_stale(pod_id, [original_match_date, match.match_date])

    for night_id in dict.fromkeys(n for n in (original_night_id, match.game_night_id) if n):
        await game_night_changed(night_id)

    return await serialize_match(match)


@router.delete("/{match_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_match(
    match_id: PydanticObjectId,
    current_player: Player = Depends(get_current_player),
):
    """Delete a match"""
    match = await Match.get(match_id)
    if not match:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Match not found")
    await require_match_admin(match, current_player)

    # Store pod_id before deleting
    pod_id = match.pod_id
    match_date = match.match_date
    night_id = match.game_night_id

    await match.delete()

    # Recalculate Elo for the pod since match was deleted
    if pod_id:
        await recalculate_pod_elo(pod_id)
        await mark_season_stale(pod_id, [match_date])
    if night_id:
        await game_night_changed(night_id)
