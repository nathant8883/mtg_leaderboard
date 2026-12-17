"""Everyone: what the whole of Pod Pal is playing, across every pod and none.

Rates, shares and averages only. Never a player, deck or pod name, and never a count.
Limited games (draft decks) are left out.
"""
from collections import defaultdict
from typing import Any, Iterable, Optional

from beanie import PydanticObjectId
from bson import ObjectId
from fastapi import APIRouter, Depends

from app.middleware.auth import get_current_player
from app.models.decklist import DeckList
from app.models.match import Match
from app.models.player import Deck, Player
from app.schemas.everyone import EveryoneResponse

router = APIRouter()

COLORS = ("W", "U", "B", "R", "G")
BRACKETS = (1, 2, 3, 4, 5)
TOP_COMMANDERS = 10


def _percent(part: int, total: int) -> Optional[float]:
    return round(100 * part / total, 1) if total else None


def everyone_figures(matches: Iterable[Match], decks: dict[str, Deck], brackets: dict[str, int]) -> dict[str, Any]:
    """The figures from the games, their decks by id, and each listed deck's bracket by deck id."""
    games = 0
    seats = 0
    minutes: list[float] = []
    first_games = first_wins = 0
    played: set[str] = set()
    color_seats = dict.fromkeys(COLORS, 0)
    color_wins = dict.fromkeys(COLORS, 0)
    commanders: dict[str, dict[str, Any]] = {}

    for match in matches:
        if match.game_mode == "limited":
            continue
        games += 1
        seats += len(match.players)
        if match.duration_seconds and match.duration_seconds > 0:
            minutes.append(match.duration_seconds / 60)
        first = match.first_player_position
        if first is not None and 0 <= first < len(match.players):
            first_games += 1
            first_wins += match.players[first].player_id == match.winner_player_id
        for seat in match.players:
            won = seat.player_id == match.winner_player_id
            played.add(seat.deck_id)
            for color in set(seat.deck_colors or []):
                if color in color_seats:
                    color_seats[color] += 1
                    color_wins[color] += won
            deck = decks.get(seat.deck_id)
            if deck is None:
                continue
            entry = commanders.setdefault(deck.commander, {"seats": 0, "wins": 0, "image_url": None, "colors": None})
            entry["seats"] += 1
            entry["wins"] += won
            if entry["image_url"] is None and deck.commander_image_url:
                entry["image_url"] = deck.commander_image_url
                entry["colors"] = deck.colors
            if entry["colors"] is None:
                entry["colors"] = deck.colors

    ranked = sorted(commanders.items(), key=lambda item: (-item[1]["seats"], -item[1]["wins"] / item[1]["seats"], item[0]))
    all_color_seats = sum(color_seats.values())
    bracket_counts = defaultdict(int)
    for deck_id in played:
        if deck_id in brackets:
            bracket_counts[brackets[deck_id]] += 1
    listed = sum(bracket_counts.values())

    return {
        "average_minutes": round(sum(minutes) / len(minutes)) if minutes else None,
        "first_seat_win_rate": _percent(first_wins, first_games),
        "average_table": round(seats / games, 1) if games else None,
        "commanders": [
            {
                "name": name,
                "image_url": entry["image_url"],
                "colors": [c for c in COLORS if c in (entry["colors"] or [])],
                "win_rate": _percent(entry["wins"], entry["seats"]),
            }
            for name, entry in ranked[:TOP_COMMANDERS]
        ],
        "colors": [
            {
                "color": color,
                "win_rate": _percent(color_wins[color], color_seats[color]),
                "share": _percent(color_seats[color], all_color_seats) or 0.0,
            }
            for color in COLORS
        ],
        "brackets": [{"bracket": b, "share": _percent(bracket_counts[b], listed) or 0.0} for b in BRACKETS],
    }


async def _decks(deck_ids: set[str]) -> dict[str, Deck]:
    ids = [PydanticObjectId(d) for d in deck_ids if ObjectId.is_valid(d)]
    return {str(deck.id): deck for deck in await Deck.find({"_id": {"$in": ids}}).to_list()}


async def _brackets(deck_ids: set[str]) -> dict[str, int]:
    """Each listed deck's rules bracket, as last worked out and stored with its list."""
    cursor = DeckList.get_pymongo_collection().find(
        {"deck_id": {"$in": list(deck_ids)}, "bracket.bracket": {"$in": list(BRACKETS)}},
        {"deck_id": 1, "bracket.bracket": 1},
    )
    return {row["deck_id"]: row["bracket"]["bracket"] async for row in cursor}


@router.get("/", response_model=EveryoneResponse, name="get_everyone")
async def get_everyone(_: Player = Depends(get_current_player)):
    matches = await Match.find({"game_mode": {"$ne": "limited"}}).to_list()
    deck_ids = {seat.deck_id for match in matches for seat in match.players}
    return everyone_figures(matches, await _decks(deck_ids), await _brackets(deck_ids))
