"""Which games belong to which game night: a game counts toward its pod's night when it started
inside the night's window."""
from datetime import datetime, timedelta
from typing import Optional

from beanie import PydanticObjectId

from app.models.game_night import GameNight
from app.models.match import Match

# Games saved before clients sent started_at: start is estimated from when they were saved, so look this
# far past the window's end for them
LATE_SAVE = timedelta(hours=12)


def match_start(match: Match) -> datetime:
    if match.started_at:
        return match.started_at
    return match.created_at - timedelta(seconds=match.duration_seconds or 0)


def in_window(night: GameNight, start: datetime) -> bool:
    return night.starts_at <= start <= night.ends_at


async def night_for_match(match: Match) -> Optional[str]:
    """Id of the pod's game night the game started in, if any (the latest-starting one when nights overlap)."""
    if not match.pod_id:
        return None
    start = match_start(match)
    night = await GameNight.find(
        GameNight.pod_id == match.pod_id,
        GameNight.cancelled_at == None,  # noqa: E711 (Beanie query)
        GameNight.starts_at <= start,
        GameNight.ends_at >= start,
    ).sort(-GameNight.starts_at).first_or_none()
    return str(night.id) if night else None


async def relink_night(night: GameNight) -> None:
    """Bring the night's games in line with its window: after it is created, re-timed or cancelled."""
    night_id = str(night.id)
    linked = await Match.find(Match.game_night_id == night_id).to_list()
    for m in linked:
        if night.cancelled_at or not in_window(night, match_start(m)):
            await m.set({Match.game_night_id: await night_for_match(m)})  # another night's window, or none
    if night.cancelled_at:
        return

    candidates = await Match.find({
        "pod_id": night.pod_id,
        "game_night_id": {"$ne": night_id},
        "$or": [
            {"started_at": {"$gte": night.starts_at, "$lte": night.ends_at}},
            {"started_at": None, "created_at": {"$gte": night.starts_at, "$lte": night.ends_at + LATE_SAVE}},
        ],
    }).to_list()
    for m in candidates:
        if in_window(night, match_start(m)):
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
