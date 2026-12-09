"""Game nights: a pod's scheduled evenings of games, with RSVPs and a wrap-up. Not tournaments (see events)."""
from datetime import datetime, timezone
from typing import Optional

from beanie import PydanticObjectId
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from app.middleware.auth import get_current_player
from app.models.game_night import GameNight, RsvpAnswer, naive_utc, utcnow
from app.models.match import Match
from app.models.player import Player
from app.models.pod import Pod
from app.routers.matches import serialize_matches
from app.schemas.game_nights import GameNightDetail, GameNightResponse
from app.services.game_nights import effects
from app.services.game_nights.linking import night_matches, relink_night
from app.services.game_nights.wrapup import night_winners

router = APIRouter()


class NightRequest(BaseModel):
    pod_id: str
    title: str = Field(default="Commander night", min_length=1)
    starts_at: datetime
    ends_at: datetime
    location: Optional[str] = None
    notes: Optional[str] = None
    host_player_id: Optional[str] = None


class NightUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1)
    starts_at: Optional[datetime] = None
    ends_at: Optional[datetime] = None
    location: Optional[str] = None
    notes: Optional[str] = None
    host_player_id: Optional[str] = None


class RsvpRequest(BaseModel):
    answer: RsvpAnswer


def utc(dt: Optional[datetime]) -> Optional[datetime]:
    """Naive UTC (as stored) to an aware datetime, so responses carry the offset."""
    return dt.replace(tzinfo=timezone.utc) if dt else None


async def load_pod_for_member(pod_id: str, player: Player) -> Pod:
    pod = await effects.get_pod(pod_id)
    if not pod:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pod not found")
    if str(player.id) not in pod.member_ids and not player.is_superuser:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not a member of this pod")
    return pod


def require_plus(pod: Pod) -> Pod:
    """The gate for Plus-only endpoints: the pod, if it is on Pod Pal Plus."""
    if not pod.plus:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Pod Pal Plus required")
    return pod


async def load_night(night_id: str, player: Player) -> tuple[GameNight, Pod]:
    night = await GameNight.get(PydanticObjectId(night_id)) if PydanticObjectId.is_valid(night_id) else None
    if not night:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Game night not found")
    return night, await load_pod_for_member(night.pod_id, player)


def check_times(starts_at: datetime, ends_at: datetime) -> None:
    if ends_at <= starts_at:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="A night has to end after it starts")


def check_host(pod: Pod, host_player_id: Optional[str]) -> None:
    if host_player_id and host_player_id not in pod.member_ids:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="The host must be in the pod")


async def avatars(nights: list[GameNight]) -> dict[str, Optional[str]]:
    ids = {r.player_id for n in nights for r in n.rsvps if r.player_id and PydanticObjectId.is_valid(r.player_id)}
    if not ids:
        return {}
    players = await Player.find({"_id": {"$in": [PydanticObjectId(i) for i in ids]}}).to_list()
    return {str(p.id): p.custom_avatar or p.picture for p in players}


def discord_url(night: GameNight, pod: Pod) -> Optional[str]:
    if pod.discord_guild_id and night.discord_channel_id and night.discord_message_id:
        return f"https://discord.com/channels/{pod.discord_guild_id}/{night.discord_channel_id}/{night.discord_message_id}"
    return None


def serialize(night: GameNight, pod: Pod, me: Player, game_count: int, pics: dict[str, Optional[str]],
              story: Optional[dict] = None) -> dict:
    mine = night.rsvp_for(player_id=str(me.id))
    story = story or {}
    return {
        "id": str(night.id),
        "pod_id": night.pod_id,
        "title": night.title,
        "starts_at": utc(night.starts_at),
        "ends_at": utc(night.ends_at),
        "location": night.location,
        "notes": night.notes,
        "host_player_id": night.host_player_id,
        "host_name": night.host_name,
        "created_by": night.created_by,
        "created_from": night.created_from,
        "status": night.status(),
        "rsvps": [{
            "player_id": r.player_id,
            "discord_user_id": r.discord_user_id,
            "display_name": r.display_name,
            "answer": r.answer,
            "avatar": pics.get(r.player_id) if r.player_id else None,
            "updated_at": utc(r.updated_at),
        } for r in night.rsvps],
        "my_rsvp": mine.answer if mine else None,
        "game_count": game_count,
        "winners": story.get("winners", []),
        "mvp": story.get("mvp"),
        "discord_url": discord_url(night, pod),
        "cancelled_at": utc(night.cancelled_at),
        "wrapped_at": utc(night.wrapped_at),
        "created_at": utc(night.created_at),
    }


async def detail(night: GameNight, pod: Pod, me: Player) -> dict:
    matches = await night_matches(night)
    wrapup = await effects.wrapup_for(night, matches) if matches else None
    story = {
        "winners": night_winners(matches, await effects.deck_art(matches)),
        "mvp": {"player_id": wrapup["mvp"]["player_id"], "player_name": wrapup["mvp"]["player_name"]}
        if wrapup and wrapup["mvp"] else None,
    }
    data = serialize(night, pod, me, len(matches), await avatars([night]), story)
    data["games"] = await serialize_matches(list(reversed(matches)))
    data["wrapup"] = wrapup
    return data


async def counts(nights: list[GameNight]) -> dict[str, int]:
    rows = await Match.get_pymongo_collection().aggregate([
        {"$match": {"game_night_id": {"$in": [str(n.id) for n in nights]}}},
        {"$group": {"_id": "$game_night_id", "n": {"$sum": 1}}},
    ])
    return {row["_id"]: row["n"] async for row in rows}


async def host_name_for(host_player_id: Optional[str]) -> Optional[str]:
    if not host_player_id:
        return None
    host = await Player.get(PydanticObjectId(host_player_id))
    return host.name if host else None


@router.post("/", status_code=status.HTTP_201_CREATED, response_model=GameNightDetail)
async def create_night(request: NightRequest, current_player: Player = Depends(get_current_player)):
    pod = await load_pod_for_member(request.pod_id, current_player)
    starts_at, ends_at = naive_utc(request.starts_at), naive_utc(request.ends_at)
    check_times(starts_at, ends_at)
    host_id = request.host_player_id or str(current_player.id)
    check_host(pod, host_id)

    night = GameNight(
        pod_id=request.pod_id,
        title=request.title.strip(),
        starts_at=starts_at,
        ends_at=ends_at,
        location=(request.location or "").strip() or None,
        notes=(request.notes or "").strip() or None,
        host_player_id=host_id,
        host_name=await host_name_for(host_id),
        created_by=str(current_player.id),
    )
    # The creator is going
    night.set_rsvp("going", current_player.name, player_id=str(current_player.id),
                   discord_user_id=current_player.discord_id)
    # Close to the start already: the new-night push stands in for the reminder
    if utcnow() >= effects.due_reminder_at(night):
        night.reminder_sent_at = utcnow()
    await night.insert()
    await relink_night(night)
    await effects.night_created(night, pod, str(current_player.id))
    return await detail(night, pod, current_player)


@router.get("/pod/{pod_id}", response_model=list[GameNightResponse])
async def list_nights(pod_id: str, current_player: Player = Depends(get_current_player)):
    """Upcoming and live nights first (soonest first), then past ones (latest first)."""
    pod = await load_pod_for_member(pod_id, current_player)
    nights = await GameNight.find(GameNight.pod_id == pod_id).to_list()
    game_counts = await counts(nights) if nights else {}
    pics = await avatars(nights)
    told = await effects.stories(nights)
    ahead = sorted((n for n in nights if n.status() in ("upcoming", "live")), key=lambda n: n.starts_at)
    past = sorted((n for n in nights if n.status() not in ("upcoming", "live")), key=lambda n: n.starts_at,
                  reverse=True)
    return [serialize(n, pod, current_player, game_counts.get(str(n.id), 0), pics, told.get(str(n.id)))
            for n in ahead + past]


@router.get("/{night_id}", response_model=GameNightDetail)
async def get_night(night_id: str, current_player: Player = Depends(get_current_player)):
    night, pod = await load_night(night_id, current_player)
    return await detail(night, pod, current_player)


@router.put("/{night_id}", response_model=GameNightDetail)
async def update_night(night_id: str, request: NightUpdate, current_player: Player = Depends(get_current_player)):
    night, pod = await load_night(night_id, current_player)
    starts_at = naive_utc(request.starts_at) or night.starts_at
    ends_at = naive_utc(request.ends_at) or night.ends_at
    check_times(starts_at, ends_at)
    retimed = (starts_at, ends_at) != (night.starts_at, night.ends_at)

    night.starts_at, night.ends_at = starts_at, ends_at
    if request.title is not None:
        night.title = request.title.strip()
    if request.location is not None:
        night.location = request.location.strip() or None
    if request.notes is not None:
        night.notes = request.notes.strip() or None
    if request.host_player_id is not None:
        check_host(pod, request.host_player_id)
        night.host_player_id = request.host_player_id
        night.host_name = await host_name_for(request.host_player_id)
    if retimed:
        # Moved later: the reminder goes out again for the new time
        if night.reminder_sent_at and utcnow() < effects.due_reminder_at(night):
            night.reminder_sent_at = None
        # Moved past its end again: it isn't over any more
        if night.wrapped_at and utcnow() < night.ends_at:
            night.wrapped_at = None
    await night.save()
    if retimed:
        await relink_night(night)
    await effects.night_updated(night)
    return await detail(night, pod, current_player)


@router.put("/{night_id}/rsvp", response_model=GameNightDetail)
async def rsvp(night_id: str, request: RsvpRequest, current_player: Player = Depends(get_current_player)):
    night, pod = await load_night(night_id, current_player)
    night.set_rsvp(request.answer, current_player.name, player_id=str(current_player.id),
                   discord_user_id=current_player.discord_id)
    await night.save()
    await effects.refresh_card(night)
    return await detail(night, pod, current_player)


@router.post("/{night_id}/cancel", response_model=GameNightDetail)
async def cancel_night(night_id: str, current_player: Player = Depends(get_current_player)):
    night, pod = await load_night(night_id, current_player)
    night.cancelled_at = utcnow()
    await night.save()
    await relink_night(night)
    await effects.refresh_card(night)
    return await detail(night, pod, current_player)


@router.post("/{night_id}/end", response_model=GameNightDetail)
async def end_night(night_id: str, current_player: Player = Depends(get_current_player)):
    """Wrap the night up now instead of an hour after it was set to end."""
    night, pod = await load_night(night_id, current_player)
    if not night.wrapped_at and not night.cancelled_at:
        now = utcnow()
        if night.starts_at < now < night.ends_at:
            # Over early: games started from here on aren't part of it
            await night.set({GameNight.ends_at: now})
            await relink_night(night)
        await effects.wrap(night)
    return await detail(night, pod, current_player)
