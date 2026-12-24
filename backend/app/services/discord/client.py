"""Discord REST calls the bot makes. Every call is a no-op returning None when the bot isn't configured."""
import json as jsonlib
import logging
from typing import Any, Optional, Sequence

import httpx

from app.config import settings

logger = logging.getLogger(__name__)

API = "https://discord.com/api/v10"

# Tests swap this for an httpx.MockTransport
transport: Optional[httpx.AsyncBaseTransport] = None


def configured() -> bool:
    return bool(settings.discord_bot_token and settings.discord_application_id)


def _client() -> httpx.AsyncClient:
    return httpx.AsyncClient(
        base_url=API,
        headers={"Authorization": f"Bot {settings.discord_bot_token}"},
        timeout=15,
        transport=transport,
    )


# A file sent with a message: its name and bytes (a PNG)
Upload = tuple[str, bytes]


async def _call(method: str, path: str, json: Any = None, bot: bool = True,
                files: Sequence[Upload] = ()) -> Optional[Any]:
    if bot and not configured():
        return None
    async with _client() as c:
        if not bot:
            c.headers.pop("Authorization", None)
        if files:
            # Multipart: the message as payload_json, each file as files[n] (its attachments entry has id n)
            r = await c.request(method, path, data={"payload_json": jsonlib.dumps(json)},
                                files=[(f"files[{i}]", (name, data, "image/png")) for i, (name, data) in enumerate(files)])
        else:
            r = await c.request(method, path, json=json)
    if r.status_code >= 400:
        logger.warning("Discord %s %s failed: %s %s", method, path, r.status_code, r.text[:300])
        return None
    return r.json() if r.content else {}


async def post_message(channel_id: str, message: dict, files: Sequence[Upload] = ()) -> Optional[dict]:
    return await _call("POST", f"/channels/{channel_id}/messages", message, files=files)


async def edit_message(channel_id: str, message_id: str, message: dict, files: Sequence[Upload] = ()) -> Optional[dict]:
    """With files, the message's `attachments` list is what it keeps: earlier files not in it go."""
    return await _call("PATCH", f"/channels/{channel_id}/messages/{message_id}", message, files=files)


async def guild_text_channels(guild_id: str) -> list[dict]:
    channels = await _call("GET", f"/guilds/{guild_id}/channels") or []
    text = [c for c in channels if c.get("type") in (0, 5)]  # text and announcement channels
    return sorted(text, key=lambda c: (c.get("position", 0), c.get("name", "")))


async def guild(guild_id: str) -> Optional[dict]:
    return await _call("GET", f"/guilds/{guild_id}")


async def original_response(interaction_token: str) -> Optional[dict]:
    """The message an interaction replied with (interaction webhooks need no bot token)."""
    return await _call("GET", f"/webhooks/{settings.discord_application_id}/{interaction_token}/messages/@original",
                       bot=False)


async def follow_up(interaction_token: str, message: dict) -> Optional[dict]:
    return await _call("POST", f"/webhooks/{settings.discord_application_id}/{interaction_token}", message, bot=False)


COMMANDS = [{
    "name": "podpal",
    "description": "Pod Pal",
    "type": 1,
    "options": [{"type": 1, "name": "night", "description": "Plan a game night"}],
}]


async def register_commands() -> None:
    if configured():
        await _call("PUT", f"/applications/{settings.discord_application_id}/commands", COMMANDS)


async def exchange_code(code: str) -> Optional[dict]:
    """Finish an authorization: the access token, and for a bot install the server it was added to."""
    async with httpx.AsyncClient(timeout=15, transport=transport) as c:
        r = await c.post(f"{API}/oauth2/token", data={
            "grant_type": "authorization_code",
            "code": code,
            "redirect_uri": settings.discord_redirect_uri,
        }, auth=(settings.discord_application_id, settings.discord_client_secret))
    if r.status_code >= 400:
        logger.warning("Discord code exchange failed: %s %s", r.status_code, r.text[:300])
        return None
    return r.json()


async def user(access_token: str) -> Optional[dict]:
    """Who an access token belongs to."""
    async with httpx.AsyncClient(timeout=15, transport=transport) as c:
        r = await c.get(f"{API}/users/@me", headers={"Authorization": f"Bearer {access_token}"})
    if r.status_code >= 400:
        logger.warning("Discord user read failed: %s %s", r.status_code, r.text[:300])
        return None
    return r.json()
