"""Which games belong to which game night: a game counts toward its pod's night when it started
inside the night's window, or in the few hours after it when someone at the table is part of the night
(times and lengths are often set roughly, and nights run long)."""
from datetime import datetime, timedelta
from typing import Iterable, Optional

from beanie import PydanticObjectId

from app.models.game_night import GameNight
from app.models.match import Match

# Games saved before clients sent started_at: start is estimated from when they were saved, so look this
# far past the window's end for them
LATE_SAVE = timedelta(hours=12)
# A game started this long after the night's end still counts when one of its players is part of the night
OVERTIME = timedelta(hours=3)
# The night wraps itself up this long after its end; one wrapped sooner was ended by hand
WRAP_AFTER = timedelta(hours=1)


def match_start(match: Match) -> datetime:
    if match.started_at:
        return match.started_at
    return match.created_at - timedelta(seconds=match.duration_seconds or 0)


def in_window(night: GameNight, start: datetime) -> bool:
    return night.starts_at <= start <= night.ends_at


def overtime_end(night: GameNight) -> datetime:
    """Until when a game can still join after the end: none once someone has ended the night by hand."""
    if night.wrapped_at and night.wrapped_at < night.ends_at + WRAP_AFTER:
        return min(night.wrapped_at, night.ends_at)
    return night.ends_at + OVERTIME


def in_overtime(night: GameNight, start: datetime) -> bool:
    return night.ends_at < start <= overtime_end(night)


def night_people(night: GameNight, games: Iterable[Match]) -> set[str]:
    """The night's people: who said they're coming or might, the host, and who played in its window."""
    people = {r.player_id for r in night.rsvps if r.player_id and r.answer in ("going", "maybe")}
    if night.host_player_id:
        people.add(night.host_player_id)
    for game in games:
        if in_window(night, match_start(game)):
            people.update(p.player_id for p in game.players)
    return people


def shares_people(match: Match, people: set[str]) -> bool:
    return any(p.player_id in people for p in match.players)


async def night_for_match(match: Match) -> Optional[str]:
    """Id of the pod's game night the game belongs to, if any: the latest-starting night it started in,
    otherwise the latest one whose overtime it started in with someone from that night at the table."""
    if not match.pod_id:
        return None
    start = match_start(match)
    nights = await GameNight.find(
        GameNight.pod_id == match.pod_id,
        GameNight.cancelled_at == None,  # noqa: E711 (Beanie query)
        GameNight.starts_at <= start,
        GameNight.ends_at >= start - OVERTIME,
    ).sort(-GameNight.starts_at).to_list()
    for night in nights:
        if in_window(night, start):
            return str(night.id)
    for night in nights:
        if in_overtime(night, start):
            games = await Match.find(Match.game_night_id == str(night.id)).to_list()
            if shares_people(match, night_people(night, games)):
                return str(night.id)
    return None


async def relink_night(night: GameNight) -> None:
    """Bring the night's games in line with its window: after it is created, re-timed or cancelled."""
    night_id = str(night.id)
    linked = await Match.find(Match.game_night_id == night_id).to_list()
    if night.cancelled_at:
        for m in linked:
            await m.set({Match.game_night_id: await night_for_match(m)})  # another night's window, or none
        return

    reach = overtime_end(night)
    candidates = await Match.find({
        "pod_id": night.pod_id,
        "game_night_id": {"$ne": night_id},
        "$or": [
            {"started_at": {"$gte": night.starts_at, "$lte": reach}},
            {"started_at": None, "created_at": {"$gte": night.starts_at, "$lte": reach + LATE_SAVE}},
        ],
    }).to_list()
    people = night_people(night, [*linked, *candidates])

    def belongs(m: Match) -> bool:
        start = match_start(m)
        return in_window(night, start) or (in_overtime(night, start) and shares_people(m, people))

    for m in linked:
        if not belongs(m):
            await m.set({Match.game_night_id: await night_for_match(m)})  # another night's window, or none
    for m in candidates:
        start = match_start(m)
        if in_window(night, start):
            await m.set({Match.game_night_id: night_id})
        elif not m.game_night_id and belongs(m):  # overtime never takes a game from another night
            await m.set({Match.game_night_id: night_id})


async def night_matches(night: GameNight) -> list[Match]:
    return await Match.find(Match.game_night_id == str(night.id)).sort(+Match.created_at).to_list()


async def game_night_changed(night_id: str) -> None:
    """A game joined, left or changed in a night: refresh what was already posted about it."""
    from app.services.game_nights import effects  # effects posts to Discord, which imports this module

    if not PydanticObjectId.is_valid(night_id):
        return
    night = await GameNight.get(PydanticObjectId(night_id))
    if night:
        await effects.games_changed(night)
