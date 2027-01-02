"""
What the admin screens read. A superuser sees every pod; anyone else, the pods they are an admin
(or the creator) of: their games, members, the guests who have played in them, and the members'
decks. Only a superuser, a deck's owner or (for a guest) an admin of a pod the guest played in
may change what is listed; the rest is there to look at.
"""
from datetime import date
from typing import Any, Optional

from beanie import PydanticObjectId
from fastapi import APIRouter, Depends

from app.middleware.auth import get_current_player
from app.models.match import Match
from app.models.player import Deck, Player
from app.models.pod import Pod
from app.schemas.admin import AdminDeck, AdminPlayer, AdminTotals
from app.schemas.pods import PodSummary
from app.services.seasons import season_number_for_date

router = APIRouter()

NOT_GUEST = {"$or": [{"is_guest": False}, {"is_guest": {"$exists": False}}]}


async def admin_pods(player: Player) -> list[Pod]:
    """The pods a player administers: every pod for a superuser."""
    if player.is_superuser:
        return await Pod.find_all().to_list()
    me = str(player.id)
    return await Pod.find({"$or": [{"admin_ids": me}, {"creator_id": me}]}).to_list()


def games_of(pods: list[Pod], player: Player) -> dict:
    """The Mongo filter for the games of those pods (every game for a superuser)."""
    return {} if player.is_superuser else {"pod_id": {"$in": [str(pod.id) for pod in pods]}}


async def can_edit_player(admin: Player, player: Player) -> bool:
    """A superuser, the player themselves, or for a guest an admin of a pod the guest played in."""
    if admin.is_superuser or str(admin.id) == str(player.id):
        return True
    if not player.is_guest:
        return False
    pods = await admin_pods(admin)
    found = await Match.find({**games_of(pods, admin), "players.player_id": str(player.id)}).first_or_none()
    return found is not None


async def pod_games(scope: dict) -> dict[str, dict[str, int]]:
    """Games and seasons played of each pod, by pod id, over the games the filter finds."""
    # Games of each pod by month; months before Season 1 are all the Founder's Season
    months = await Match.aggregate([
        {"$match": scope},
        {"$group": {
            "_id": {"pod": "$pod_id", "year": {"$year": "$match_date"}, "month": {"$month": "$match_date"}},
            "games": {"$sum": 1},
        }},
    ]).to_list()
    games: dict[str, int] = {}
    seasons: dict[str, set[int]] = {}
    for row in months:
        pod_id: Optional[str] = row["_id"].get("pod")
        if not pod_id:
            continue
        games[pod_id] = games.get(pod_id, 0) + row["games"]
        seasons.setdefault(pod_id, set()).add(season_number_for_date(date(row["_id"]["year"], row["_id"]["month"], 1)))
    return {pod_id: {"games": count, "seasons": len(seasons[pod_id])} for pod_id, count in games.items()}


@router.get("/pods", response_model=list[PodSummary])
async def get_admin_pods(current_player: Player = Depends(get_current_player)):
    """The pods I administer."""
    me = str(current_player.id)
    return [
        {
            "id": str(pod.id),
            "name": pod.name,
            "description": pod.description,
            "custom_image": pod.custom_image,
            "creator_id": pod.creator_id,
            "member_count": len(pod.member_ids),
            "is_admin": True,
            "is_creator": pod.creator_id == me,
            "plus": pod.plus,
            "created_at": pod.created_at,
        }
        for pod in await admin_pods(current_player)
    ]


@router.get("/players", response_model=list[AdminPlayer])
async def get_admin_players(current_player: Player = Depends(get_current_player)):
    """The members of my pods (every player for a superuser) and the guests who played in them."""
    pods = await admin_pods(current_player)
    in_pods: dict[str, list[str]] = {}
    for pod in pods:
        for member_id in pod.member_ids:
            in_pods.setdefault(member_id, []).append(str(pod.id))

    if current_player.is_superuser:
        members = await Player.find({**NOT_GUEST, "deleted_at": None}).to_list()
    else:
        ids = [PydanticObjectId(pid) for pid in in_pods if PydanticObjectId.is_valid(pid)]
        members = await Player.find({"_id": {"$in": ids}, **NOT_GUEST, "deleted_at": None}).to_list()

    # Guests, from the games they played in
    seats = await Match.aggregate([
        {"$match": games_of(pods, current_player)},
        {"$unwind": "$players"},
        {"$group": {"_id": "$players.player_id", "pods": {"$addToSet": "$pod_id"}}},
    ]).to_list()
    played = {row["_id"]: [pid for pid in row["pods"] if pid] for row in seats if row["_id"]}
    guest_ids = [PydanticObjectId(pid) for pid in played if PydanticObjectId.is_valid(pid)]
    guests = await Player.find({"_id": {"$in": guest_ids}, "is_guest": True}).to_list() if guest_ids else []

    me = str(current_player.id)
    out: list[dict[str, Any]] = []
    for player in [*members, *guests]:
        pid = str(player.id)
        out.append({
            "id": pid,
            "name": player.name,
            "avatar": player.avatar,
            "picture": player.picture,
            "custom_avatar": player.custom_avatar,
            "kill_messages": player.kill_messages,
            "deck_ids": player.deck_ids,
            "created_at": player.created_at,
            "is_guest": bool(player.is_guest),
            "pod_ids": played.get(pid, []) if player.is_guest else in_pods.get(pid, []),
            "can_edit": current_player.is_superuser or pid == me or bool(player.is_guest),
        })
    return out


@router.get("/decks", response_model=list[AdminDeck])
async def get_admin_decks(current_player: Player = Depends(get_current_player)):
    """Every deck of my pods' members, the retired ones too (every deck for a superuser)."""
    if current_player.is_superuser:
        decks = await Deck.find_all().to_list()
    else:
        owners = {member_id for pod in await admin_pods(current_player) for member_id in pod.member_ids}
        decks = await Deck.find({"player_id": {"$in": list(owners)}}).to_list()
    me = str(current_player.id)
    return [
        {
            "id": str(deck.id),
            "name": deck.name,
            "player_id": deck.player_id,
            "commander": deck.commander,
            "commander_image_url": deck.commander_image_url,
            "colors": deck.colors,
            "disabled": deck.disabled,
            "is_quick_deck": deck.is_quick_deck,
            "created_by_player_id": deck.created_by_player_id,
            "created_at": deck.created_at,
            "can_edit": current_player.is_superuser or deck.player_id == me,
        }
        for deck in decks
    ]


@router.get("/totals", response_model=AdminTotals)
async def get_admin_totals(current_player: Player = Depends(get_current_player)):
    """All-time games (and wins) of each deck, games of each player, and games and seasons played
    of each pod, over every game of my pods: the admin screens' counts, without loading every game."""
    scope = games_of(await admin_pods(current_player), current_player)
    seats = await Match.aggregate([
        {"$match": scope},
        {"$unwind": "$players"},
        {"$group": {
            "_id": {"deck": "$players.deck_id", "player": "$players.player_id", "pod": "$pod_id"},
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

    pod_players: dict[str, dict[str, int]] = {}
    for row in seats:
        pod_id, player_id = row["_id"].get("pod"), row["_id"].get("player")
        if pod_id and player_id:
            counts = pod_players.setdefault(pod_id, {})
            counts[player_id] = counts.get(player_id, 0) + row["games"]
    pods = await pod_games(scope)
    return {
        "decks": decks,
        "players": players,
        "pods": {pod_id: {**t, "players": pod_players.get(pod_id, {})} for pod_id, t in pods.items()},
    }
