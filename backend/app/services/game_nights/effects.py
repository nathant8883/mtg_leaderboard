"""What happens around a night besides storing it: the Discord card, reminders, the wrap-up, pushes.

Nothing here raises into the request that triggered it: a Discord or push outage logs and moves on.
"""
import asyncio
import logging
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from typing import Optional
from zoneinfo import ZoneInfo

from beanie import PydanticObjectId

from app.config import settings
from app.models.analytics import EloHistoryEntry
from app.models.game_night import GameNight, utcnow
from app.models.match import Match
from app.models.player import Deck, Player
from app.models.pod import Pod
from app.services.discord import cards
from app.services.discord import client as discord
from app.services.discord import night_image
from app.services.game_nights.linking import WRAP_AFTER, night_matches
from app.services.game_nights.wrapup import DeckArt, build_wrapup, night_winners
from app.services.notify import notify

logger = logging.getLogger(__name__)

REMIND_BEFORE = timedelta(hours=2)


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


async def deck_art(matches: list[Match]) -> dict[str, DeckArt]:
    """Commander and art of every deck played in these games, by deck id."""
    ids = {PydanticObjectId(p.deck_id) for m in matches for p in m.players if PydanticObjectId.is_valid(p.deck_id)}
    if not ids:
        return {}
    return {str(d.id): DeckArt(d.commander, d.commander_image_url)
            for d in await Deck.find({"_id": {"$in": list(ids)}}).to_list()}


async def pictures(player_ids: set[str]) -> dict[str, Optional[str]]:
    """Each player's picture: their own, then Google's."""
    oids = [PydanticObjectId(i) for i in player_ids if PydanticObjectId.is_valid(i)]
    if not oids:
        return {}
    return {str(p.id): p.custom_avatar or p.picture for p in await Player.find({"_id": {"$in": oids}}).to_list()}


async def wrapup_for(night: GameNight, matches: Optional[list[Match]] = None) -> Optional[dict]:
    matches = await night_matches(night) if matches is None else matches
    if not matches:
        return None
    entries = await EloHistoryEntry.find({"match_id": {"$in": [str(m.id) for m in matches]}}).to_list()
    pics = await pictures({p.player_id for m in matches for p in m.players})
    return build_wrapup(night, matches, entries, await deck_art(matches), pics)


async def stories(nights: list[GameNight]) -> dict[str, dict]:
    """Per night with games: its winners in play order (the strip of art) and its MVP. Three queries
    for any number of nights."""
    if not nights:
        return {}
    by_night: defaultdict[str, list[Match]] = defaultdict(list)
    for m in await Match.find({"game_night_id": {"$in": [str(n.id) for n in nights]}}).to_list():
        by_night[m.game_night_id].append(m)
    matches = [m for ms in by_night.values() for m in ms]
    if not matches:
        return {}
    entries = await EloHistoryEntry.find({"match_id": {"$in": [str(m.id) for m in matches]}}).to_list()
    art = await deck_art(matches)
    out = {}
    for night in nights:
        games = by_night.get(str(night.id))
        if games:
            mvp = build_wrapup(night, games, entries, art)["mvp"]
            out[str(night.id)] = {
                "winners": night_winners(games, art),
                "mvp": {"player_id": mvp["player_id"], "player_name": mvp["player_name"]} if mvp else None,
            }
    return out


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


async def post_card(night: GameNight, pod: Pod) -> None:
    """Post the night's card to the pod's channel, and keep where it is."""
    try:
        posted = await discord.post_message(pod.discord_channel_id, await card_message(night))
        if posted:
            await night.set({GameNight.discord_channel_id: pod.discord_channel_id,
                             GameNight.discord_message_id: posted["id"]})
    except Exception:
        logger.exception("Posting the night to Discord failed")


async def channel_chosen(pod: Pod) -> None:
    """The pod's channel was picked: post the nights still ahead that Discord doesn't have yet."""
    nights = await GameNight.find({
        "pod_id": str(pod.id), "discord_channel_id": None, "cancelled_at": None, "wrapped_at": None,
        "ends_at": {"$gt": utcnow()},
    }).sort(+GameNight.starts_at).to_list()
    for night in nights:
        await post_card(night, pod)


async def use_pod_channel(night: GameNight, pod: Optional[Pod]) -> None:
    """A night made before the pod had a channel (or whose card didn't post) takes the pod's."""
    if not night.discord_channel_id and pod and pod.discord_channel_id:
        await night.set({GameNight.discord_channel_id: pod.discord_channel_id})


async def night_created(night: GameNight, pod: Pod, by_player_id: Optional[str]) -> None:
    """Post the card to the pod's channel (unless it was created from Discord, which replies with it)
    and tell the pod."""
    if night.created_from == "app" and pod.discord_channel_id:
        await post_card(night, pod)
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
    await use_pod_channel(night, pod)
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
    # Only here, as the night ends: a later edit to an old night must not post it
    await use_pod_channel(night, await get_pod(night.pod_id))
    await refresh_wrapup(night, wrapup)


def day_label(dt: datetime) -> str:
    """Thursday, Dec 4"""
    return f"{dt.strftime('%A, %b')} {dt.day}"


async def wrapup_picture(night: GameNight, matches: list[Match], wrapup: dict) -> bytes:
    """The night's card for Discord: the winners' art, the title, the figures and the top three."""
    winners = night_winners(matches, await deck_art(matches))
    art = await night_image.fetch_strip([w["commander_image_url"] for w in winners])
    return await asyncio.to_thread(
        night_image.render_night_card,
        when=day_label(local(night.starts_at, await get_pod(night.pod_id))),
        title=night.title,
        figures=cards.wrapup_figures(wrapup),
        rows=cards.wrapup_rows(wrapup),
        art=art,
    )


async def refresh_wrapup(night: GameNight, wrapup: Optional[dict] = None) -> None:
    """Post the wrap-up, or edit the one already posted (games saved late change it)."""
    if not night.discord_channel_id:
        return
    try:
        matches = await night_matches(night)
        if not matches:
            return
        wrapup = wrapup or await wrapup_for(night, matches)
        message = cards.wrapup_message(night)
        files = [(cards.WRAPUP_FILE, await wrapup_picture(night, matches, wrapup))]
        if night.discord_wrapup_message_id:
            await discord.edit_message(night.discord_channel_id, night.discord_wrapup_message_id, message, files)
        else:
            posted = await discord.post_message(night.discord_channel_id, message, files)
            if posted:
                await night.set({GameNight.discord_wrapup_message_id: posted["id"]})
    except Exception:
        logger.exception("Posting the wrap-up failed")
