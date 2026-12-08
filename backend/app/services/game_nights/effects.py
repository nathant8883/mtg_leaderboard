"""What happens around a night besides storing it: the Discord card, reminders, the wrap-up, pushes.

Nothing here raises into the request that triggered it: a Discord or push outage logs and moves on.
"""
import logging
from datetime import datetime, timedelta, timezone
from typing import Optional
from zoneinfo import ZoneInfo

from beanie import PydanticObjectId

from app.config import settings
from app.models.analytics import EloHistoryEntry
from app.models.game_night import GameNight, utcnow
from app.models.player import Player
from app.models.pod import Pod
from app.services.discord import cards
from app.services.discord import client as discord
from app.services.game_nights.linking import night_matches
from app.services.game_nights.wrapup import build_wrapup
from app.services.notify import notify

logger = logging.getLogger(__name__)

REMIND_BEFORE = timedelta(hours=2)
WRAP_AFTER = timedelta(hours=1)


def night_path(night: GameNight) -> str:
    return f"/events/nights/{night.id}"


def pod_zone(pod: Optional[Pod]) -> ZoneInfo:
    return ZoneInfo((pod.timezone if pod else None) or settings.season_timezone)


def local(dt: datetime, pod: Optional[Pod]) -> datetime:
    return dt.replace(tzinfo=timezone.utc).astimezone(pod_zone(pod))


def clock(dt: datetime) -> str:
    return dt.strftime("%I:%M %p").lstrip("0")


async def get_pod(pod_id: str) -> Optional[Pod]:
    return await Pod.get(PydanticObjectId(pod_id)) if PydanticObjectId.is_valid(pod_id) else None


async def discord_ids(night: GameNight) -> dict[str, str]:
    """Linked Discord ids of everyone the night's posts name."""
    ids = {r.player_id for r in night.rsvps if r.player_id}
    if night.host_player_id:
        ids.add(night.host_player_id)
    oids = [PydanticObjectId(i) for i in ids if PydanticObjectId.is_valid(i)]
    if not oids:
        return {}
    players = await Player.find({"_id": {"$in": oids}, "discord_id": {"$ne": None}}).to_list()
    return {str(p.id): p.discord_id for p in players}


async def wrapup_for(night: GameNight) -> Optional[dict]:
    matches = await night_matches(night)
    if not matches:
        return None
    entries = await EloHistoryEntry.find({"match_id": {"$in": [str(m.id) for m in matches]}}).to_list()
    return build_wrapup(night, matches, entries)


async def card_message(night: GameNight) -> dict:
    games = len(await night_matches(night))
    return cards.night_card(night, await discord_ids(night), games)


async def refresh_card(night: GameNight) -> None:
    if not (night.discord_channel_id and night.discord_message_id):
        return
    try:
        await discord.edit_message(night.discord_channel_id, night.discord_message_id, await card_message(night))
    except Exception:
        logger.exception("Refreshing the Discord card failed")


def due_reminder_at(night: GameNight) -> datetime:
    return night.starts_at - REMIND_BEFORE


async def night_created(night: GameNight, pod: Pod, by_player_id: Optional[str]) -> None:
    """Post the card to the pod's channel (unless it was created from Discord, which replies with it)
    and tell the pod."""
    try:
        if night.created_from == "app" and pod.discord_channel_id:
            posted = await discord.post_message(pod.discord_channel_id, await card_message(night))
            if posted:
                await night.set({GameNight.discord_channel_id: pod.discord_channel_id,
                                 GameNight.discord_message_id: posted["id"]})
    except Exception:
        logger.exception("Posting the night to Discord failed")
    try:
        start = local(night.starts_at, pod)
        body = f"{start.strftime('%a %b')} {start.day}, {clock(start)}" + (f" · {night.location}" if night.location else "")
        await notify([m for m in pod.member_ids if m != by_player_id], night.title, body, night_path(night))
    except Exception:
        logger.exception("Push for a new night failed")


async def night_updated(night: GameNight) -> None:
    await refresh_card(night)
    if night.wrapped_at:
        await refresh_wrapup(night)


async def games_changed(night: GameNight) -> None:
    await refresh_card(night)
    if night.wrapped_at:
        await refresh_wrapup(night)


async def send_reminder(night: GameNight) -> None:
    await night.set({GameNight.reminder_sent_at: utcnow()})
    coming = [r.player_id for r in night.rsvps if r.answer in ("going", "maybe") and r.player_id]
    pod = await get_pod(night.pod_id)
    try:
        body = f"Starts at {clock(local(night.starts_at, pod))}" + (f" · {night.location}" if night.location else "")
        await notify(coming, night.title, body, night_path(night))
    except Exception:
        logger.exception("Reminder push failed")
    if night.discord_channel_id:
        try:
            await discord.post_message(night.discord_channel_id, cards.reminder(
                night, await discord_ids(night), pod.discord_guild_id if pod else None))
        except Exception:
            logger.exception("Reminder post failed")


async def wrap(night: GameNight) -> None:
    """End the night: mark it wrapped, tell who played, post the wrap-up."""
    await night.set({GameNight.wrapped_at: utcnow()})
    await refresh_card(night)
    wrapup = await wrapup_for(night)
    if not wrapup:
        return
    try:
        played = [p["player_id"] for p in wrapup["players"]]
        mvp = wrapup["mvp"]
        body = f"{wrapup['games']} games" + (f" · MVP {mvp['player_name']}" if mvp else "")
        await notify(played, f"{night.title} · Wrap-up", body, night_path(night))
    except Exception:
        logger.exception("Wrap-up push failed")
    await refresh_wrapup(night, wrapup)


async def refresh_wrapup(night: GameNight, wrapup: Optional[dict] = None) -> None:
    """Post the wrap-up, or edit the one already posted (games saved late change it)."""
    if not night.discord_channel_id:
        return
    try:
        wrapup = wrapup or await wrapup_for(night)
        if not wrapup:
            return
        message = cards.wrapup_card(night, wrapup, await discord_ids(night))
        if night.discord_wrapup_message_id:
            await discord.edit_message(night.discord_channel_id, night.discord_wrapup_message_id, message)
        else:
            posted = await discord.post_message(night.discord_channel_id, message)
            if posted:
                await night.set({GameNight.discord_wrapup_message_id: posted["id"]})
    except Exception:
        logger.exception("Posting the wrap-up failed")
