"""Discord: adding the Pod Pal bot to a pod's server, the bot's interactions (slash command, RSVP buttons)
and linking a Discord account to a player."""
import json
import logging
from datetime import timedelta
from typing import Literal, Optional
from urllib.parse import urlencode
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from beanie import PydanticObjectId
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request, status
from fastapi.responses import JSONResponse, RedirectResponse
from itsdangerous import BadSignature, URLSafeSerializer
from pydantic import BaseModel

from app.config import settings
from app.middleware.auth import get_current_player
from app.models.game_night import GameNight, utcnow
from app.models.player import Player
from app.models.pod import Pod
from app.schemas.base import ApiModel
from app.services.discord import cards
from app.services.discord import client as discord
from app.services.discord.parse import parse_length, parse_when
from app.services.discord.verify import signature_ok
from app.services.game_nights import effects
from app.services.game_nights.linking import relink_night

logger = logging.getLogger(__name__)
router = APIRouter()

# View Channel, Send Messages, Embed Links, Read Message History
BOT_PERMISSIONS = (1 << 10) | (1 << 11) | (1 << 14) | (1 << 16)
DEFAULT_LENGTH_MINUTES = 210


def _signer(salt: str) -> URLSafeSerializer:
    return URLSafeSerializer(settings.jwt_secret_key, salt=salt)


# --- Pod connection -------------------------------------------------------------------------------

class DiscordPodStatus(ApiModel):
    available: bool  # The server has a Discord application configured
    connected: bool
    guild_name: str | None
    channel_id: str | None
    channel_name: str | None


class DiscordChannel(ApiModel):
    id: str
    name: str


class ConnectUrl(ApiModel):
    url: str


class ChannelRequest(BaseModel):
    channel_id: str


def authorize_url(scope: str, state: str, **extra) -> str:
    query = urlencode({
        "client_id": settings.discord_application_id,
        "scope": scope,
        "response_type": "code",
        "redirect_uri": settings.discord_redirect_uri,
        "state": state,
        **extra,
    })
    return f"https://discord.com/oauth2/authorize?{query}"


async def load_admin_pod(pod_id: str, player: Player) -> Pod:
    pod = await effects.get_pod(pod_id)
    if not pod:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pod not found")
    pid = str(player.id)
    if not (player.is_superuser or pod.creator_id == pid or pid in pod.admin_ids):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Pod admins only")
    return pod


def pod_status(pod: Pod) -> dict:
    return {
        "available": discord.configured(),
        "connected": bool(pod.discord_guild_id),
        "guild_name": pod.discord_guild_name,
        "channel_id": pod.discord_channel_id,
        "channel_name": pod.discord_channel_name,
    }


@router.get("/pods/{pod_id}", response_model=DiscordPodStatus)
async def get_pod_discord(pod_id: str, current_player: Player = Depends(get_current_player)):
    pod = await effects.get_pod(pod_id)
    if not pod or (str(current_player.id) not in pod.member_ids and not current_player.is_superuser):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pod not found")
    return pod_status(pod)


@router.get("/pods/{pod_id}/connect-url", response_model=ConnectUrl)
async def connect_url(pod_id: str, return_to: Literal["web", "app"] = "web", timezone: Optional[str] = None,
                      current_player: Player = Depends(get_current_player)):
    """Where to send the admin to add the bot to their server. timezone (IANA, from the admin's device) becomes the
    pod's, for reading times typed in Discord."""
    await load_admin_pod(pod_id, current_player)
    if timezone:
        try:
            ZoneInfo(timezone)
        except (ZoneInfoNotFoundError, ValueError):
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Unknown timezone")
    state = _signer("discord-connect").dumps(
        {"pod": pod_id, "player": str(current_player.id), "r": return_to, "tz": timezone})
    return {"url": authorize_url("bot applications.commands", state, permissions=BOT_PERMISSIONS)}


def back_to_app(return_to: str, pod_id: str, result: str) -> RedirectResponse:
    if return_to == "app":
        return RedirectResponse(f"podpal://pod/{pod_id}?discord={result}")
    return RedirectResponse(f"{settings.frontend_url.rstrip('/')}/pod?discord={result}&pod={pod_id}")


@router.get("/connect/callback", include_in_schema=False)
async def connect_callback(state: str, code: Optional[str] = None, error: Optional[str] = None):
    try:
        data = _signer("discord-connect").loads(state)
    except BadSignature:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Bad state")
    if "link" in data:
        return await back_from_linking(data, code)
    pod = await effects.get_pod(data["pod"])
    if not pod:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pod not found")
    if error or not code:
        return back_to_app(data["r"], data["pod"], "cancelled")
    granted = await discord.exchange_code(code)
    guild = (granted or {}).get("guild")
    if not guild:
        return back_to_app(data["r"], data["pod"], "failed")
    changes = {Pod.discord_guild_id: guild["id"], Pod.discord_guild_name: guild.get("name")}
    if data.get("tz"):
        changes[Pod.timezone] = data["tz"]
    if pod.discord_guild_id != guild["id"]:
        changes.update({Pod.discord_channel_id: None, Pod.discord_channel_name: None})
    await pod.set(changes)
    return back_to_app(data["r"], data["pod"], "connected")


@router.get("/pods/{pod_id}/channels", response_model=list[DiscordChannel])
async def list_channels(pod_id: str, current_player: Player = Depends(get_current_player)):
    pod = await load_admin_pod(pod_id, current_player)
    if not pod.discord_guild_id:
        return []
    return [{"id": c["id"], "name": c["name"]} for c in await discord.guild_text_channels(pod.discord_guild_id)]


@router.put("/pods/{pod_id}/channel", response_model=DiscordPodStatus)
async def set_channel(pod_id: str, request: ChannelRequest, background: BackgroundTasks,
                      current_player: Player = Depends(get_current_player)):
    pod = await load_admin_pod(pod_id, current_player)
    channels = await discord.guild_text_channels(pod.discord_guild_id) if pod.discord_guild_id else []
    channel = next((c for c in channels if c["id"] == request.channel_id), None)
    if not channel:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Channel not found in the server")
    await pod.set({Pod.discord_channel_id: channel["id"], Pod.discord_channel_name: channel["name"]})
    background.add_task(effects.channel_chosen, pod)
    return pod_status(pod)


@router.delete("/pods/{pod_id}", response_model=DiscordPodStatus)
async def disconnect(pod_id: str, current_player: Player = Depends(get_current_player)):
    pod = await load_admin_pod(pod_id, current_player)
    await pod.set({Pod.discord_guild_id: None, Pod.discord_guild_name: None,
                   Pod.discord_channel_id: None, Pod.discord_channel_name: None})
    return pod_status(pod)


# --- Linking a Discord account ----------------------------------------------------------------------

class LinkRequest(BaseModel):
    token: str


class LinkPreview(ApiModel):
    discord_username: str


class LinkResult(ApiModel):
    discord_username: str | None


class LinkUrl(ApiModel):
    url: str | None  # None when the server has no Discord application configured


def link_url(discord_user_id: str, username: str) -> str:
    token = _signer("discord-link").dumps({"id": discord_user_id, "name": username})
    return f"{settings.frontend_url.rstrip('/')}/link/discord?t={token}"


def read_link_token(token: str) -> dict:
    try:
        return _signer("discord-link").loads(token)
    except BadSignature:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="This link isn't valid")


@router.get("/link/url", response_model=LinkUrl)
async def link_start(return_to: Literal["web", "app"] = "web", current_player: Player = Depends(get_current_player)):
    """Where Settings sends a player to link their Discord account."""
    if not discord.configured():
        return {"url": None}
    # The same callback as connecting a pod, so the Developer Portal needs only the one redirect
    state = _signer("discord-connect").dumps({"link": str(current_player.id), "r": return_to})
    return {"url": authorize_url("identify", state)}


async def back_from_linking(data: dict, code: Optional[str]) -> RedirectResponse:
    """Back to Settings with a link token only the player who asked can use; the app then posts it to /link."""
    result = "cancelled"
    if code:
        granted = await discord.exchange_code(code)
        user = await discord.user(granted["access_token"]) if granted else None
        result = _signer("discord-link").dumps(
            {"id": user["id"], "name": user["username"], "player": data["link"]}) if user else "failed"
    base = "podpal:/" if data["r"] == "app" else settings.frontend_url.rstrip("/")
    return RedirectResponse(f"{base}/me/settings?{urlencode({'discord': result})}")


@router.get("/link", response_model=LinkPreview)
async def link_preview(t: str, current_player: Player = Depends(get_current_player)):
    return {"discord_username": read_link_token(t)["name"]}


@router.post("/link", response_model=LinkResult)
async def link(request: LinkRequest, current_player: Player = Depends(get_current_player)):
    data = read_link_token(request.token)
    discord_id, username = data["id"], data["name"]
    player_id = str(current_player.id)
    if data.get("player", player_id) != player_id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="This link isn't valid")

    # One Pod Pal player per Discord account: a link made again from another account moves
    await Player.find({"discord_id": discord_id, "_id": {"$ne": current_player.id}}).update_many(
        {"$set": {"discord_id": None, "discord_username": None}})
    await current_player.set({Player.discord_id: discord_id, Player.discord_username: username})

    # Their Discord answers become theirs (and merge with any they gave in the app, the latest winning)
    for night in await GameNight.find({"rsvps.discord_user_id": discord_id}).to_list():
        mine = [r for r in night.rsvps if r.discord_user_id == discord_id or r.player_id == player_id]
        keep = max(mine, key=lambda r: r.updated_at)
        keep.player_id, keep.discord_user_id, keep.display_name = player_id, discord_id, current_player.name
        night.rsvps = [r for r in night.rsvps if r is keep or r not in mine]
        await night.save()
        await effects.refresh_card(night)
    return {"discord_username": username}


@router.delete("/link", response_model=LinkResult)
async def unlink(current_player: Player = Depends(get_current_player)):
    await current_player.set({Player.discord_id: None, Player.discord_username: None})
    return {"discord_username": None}


# --- Interactions (Discord calls this) -----------------------------------------------------------------

PING, COMMAND, COMPONENT, MODAL_SUBMIT = 1, 2, 3, 5
PONG, MESSAGE, UPDATE_MESSAGE, MODAL = 1, 4, 7, 9
EPHEMERAL = 64


def ephemeral(text: str) -> dict:
    return {"type": MESSAGE, "data": {"content": text, "flags": EPHEMERAL}}


def discord_user(payload: dict) -> tuple[str, str, str]:
    """(id, username, display name) of whoever clicked or typed."""
    member = payload.get("member") or {}
    user = member.get("user") or payload.get("user") or {}
    display = member.get("nick") or user.get("global_name") or user.get("username") or "Someone"
    return user.get("id", ""), user.get("username") or display, display


async def pods_for(payload: dict) -> list[Pod]:
    """The pod whose channel this is; otherwise every pod connected to this server (one server can hold several)."""
    channel_id, guild_id = payload.get("channel_id"), payload.get("guild_id")
    if not guild_id:
        return []
    if channel_id:
        pod = await Pod.find_one(Pod.discord_guild_id == guild_id, Pod.discord_channel_id == channel_id)
        if pod:
            return [pod]
    return await Pod.find(Pod.discord_guild_id == guild_id).sort(+Pod.name).to_list()


async def pod_in_server(pod_id: str, payload: dict) -> Optional[Pod]:
    pod = await effects.get_pod(pod_id)
    return pod if pod and pod.discord_guild_id and pod.discord_guild_id == payload.get("guild_id") else None


def text_input(custom_id: str, label: str, style: int = 1, value: str = "", required: bool = True,
               placeholder: str = "") -> dict:
    field = {"type": 4, "custom_id": custom_id, "label": label, "style": style, "required": required}
    if value:
        field["value"] = value
    if placeholder:
        field["placeholder"] = placeholder
    return {"type": 1, "components": [field]}


def night_modal(pod: Pod) -> dict:
    return {
        "type": MODAL,
        "data": {
            "custom_id": f"night:new:{pod.id}",
            "title": f"Game night · {pod.name}"[:45],
            "components": [
                text_input("title", "Title", value="Commander night"),
                text_input("when", "When", placeholder="Tuesday 6pm"),
                text_input("length", "Length", value="3h 30m"),
                text_input("where", "Where", required=False),
                text_input("notes", "Notes", style=2, required=False),
            ],
        },
    }


def pick_pod(pods: list[Pod]) -> dict:
    """Several pods share this server and the channel is none of theirs: ask which one."""
    buttons = [{"type": 2, "style": 2, "label": p.name[:80], "custom_id": f"night:pod:{p.id}"} for p in pods[:25]]
    rows = [{"type": 1, "components": buttons[i:i + 5]} for i in range(0, len(buttons), 5)]
    return {"type": MESSAGE, "data": {"content": "Which pod?", "flags": EPHEMERAL, "components": rows}}


def modal_values(payload: dict) -> dict[str, str]:
    values = {}
    for row in payload.get("data", {}).get("components", []):
        for field in row.get("components", []):
            values[field["custom_id"]] = (field.get("value") or "").strip()
    return values


async def remember_card(night_id: str, interaction_token: str) -> None:
    """The card was the interaction's reply; keep its id so it can be edited later."""
    message = await discord.original_response(interaction_token)
    night = await GameNight.get(PydanticObjectId(night_id))
    if message and night:
        await night.set({GameNight.discord_channel_id: message["channel_id"], GameNight.discord_message_id: message["id"]})


async def night_from_modal(payload: dict, background: BackgroundTasks) -> dict:
    pod_id = payload["data"]["custom_id"].split(":")[2]
    pod = await pod_in_server(pod_id, payload)
    if not pod:
        return ephemeral("This server isn't connected to that pod.")
    values = modal_values(payload)
    zone = pod.timezone or settings.season_timezone
    starts_at = parse_when(values.get("when", ""), zone)
    if not starts_at:
        return ephemeral(f"Couldn't read the time \"{values.get('when', '')}\".")
    minutes = parse_length(values.get("length", "")) or DEFAULT_LENGTH_MINUTES
    user_id, username, display = discord_user(payload)
    player = await Player.find_one(Player.discord_id == user_id) if user_id else None

    night = GameNight(
        pod_id=str(pod.id),
        title=values.get("title") or "Commander night",
        starts_at=starts_at,
        ends_at=starts_at + timedelta(minutes=minutes),
        location=values.get("where") or None,
        notes=values.get("notes") or None,
        host_player_id=str(player.id) if player else None,
        host_name=player.name if player else display,
        created_by=str(player.id) if player else None,
        created_from="discord",
        discord_channel_id=payload.get("channel_id"),
    )
    night.set_rsvp("going", player.name if player else display,
                   player_id=str(player.id) if player else None, discord_user_id=user_id)
    if utcnow() >= effects.due_reminder_at(night):
        night.reminder_sent_at = utcnow()
    await night.insert()
    await relink_night(night)

    background.add_task(remember_card, str(night.id), payload["token"])
    background.add_task(effects.night_created, night, pod, str(player.id) if player else None)
    return {"type": MESSAGE, "data": await effects.card_message(night)}


async def rsvp_from_button(payload: dict, background: BackgroundTasks) -> dict:
    _, night_id, answer = payload["data"]["custom_id"].split(":", 2)
    night = await GameNight.get(PydanticObjectId(night_id)) if PydanticObjectId.is_valid(night_id) else None
    if not night or answer not in ("going", "maybe", "no"):
        return ephemeral("That night is gone.")
    if night.status() not in ("upcoming", "live"):
        return {"type": UPDATE_MESSAGE, "data": await effects.card_message(night)}

    user_id, username, display = discord_user(payload)
    player = await Player.find_one(Player.discord_id == user_id)
    night.set_rsvp(answer, player.name if player else display,
                   player_id=str(player.id) if player else None, discord_user_id=user_id)
    await night.save()

    # Remember where the card lives (a card posted before its id was stored, or a re-post)
    message = payload.get("message") or {}
    if message.get("id") and not night.discord_message_id:
        await night.set({GameNight.discord_channel_id: message.get("channel_id") or payload.get("channel_id"),
                         GameNight.discord_message_id: message["id"]})
    if not player:
        background.add_task(discord.follow_up, payload["token"], cards.link_prompt(link_url(user_id, username)))
    return {"type": UPDATE_MESSAGE, "data": await effects.card_message(night)}


@router.post("/interactions", include_in_schema=False)
async def interactions(request: Request, background: BackgroundTasks):
    body = await request.body()
    if not signature_ok(settings.discord_public_key,
                        request.headers.get("X-Signature-Ed25519", ""),
                        request.headers.get("X-Signature-Timestamp", ""), body):
        return JSONResponse({"error": "invalid request signature"}, status_code=401)
    payload = json.loads(body)
    kind = payload.get("type")

    if kind == PING:
        return {"type": PONG}
    custom_id = payload.get("data", {}).get("custom_id", "")
    if kind == COMMAND:
        options = payload.get("data", {}).get("options") or []
        if payload.get("data", {}).get("name") == "podpal" and options and options[0].get("name") == "night":
            pods = await pods_for(payload)
            if not pods:
                return ephemeral("This server isn't connected to a Pod Pal pod.")
            return night_modal(pods[0]) if len(pods) == 1 else pick_pod(pods)
        return ephemeral("Unknown command.")
    if kind == COMPONENT and custom_id.startswith("night:pod:"):
        pod = await pod_in_server(custom_id.split(":")[2], payload)
        return night_modal(pod) if pod else ephemeral("This server isn't connected to that pod.")
    if kind == MODAL_SUBMIT and custom_id.startswith("night:new:"):
        return await night_from_modal(payload, background)
    if kind == COMPONENT and custom_id.startswith("rsvp:"):
        return await rsvp_from_button(payload, background)
    return ephemeral("Unknown action.")
