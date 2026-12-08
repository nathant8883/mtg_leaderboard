"""Push notifications to players' phones (Expo) and installed web apps (web push)."""
import asyncio
import json
import logging
from typing import Iterable, Optional

import httpx

from app.config import settings
from app.models.push import PushTarget

logger = logging.getLogger(__name__)

EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send"

# Tests swap these for fakes
expo_transport: Optional[httpx.AsyncBaseTransport] = None


def _webpush(subscription: dict, payload: str) -> None:
    from pywebpush import webpush  # imported here so the app starts without it in environments that don't push

    webpush(
        subscription_info=subscription,
        data=payload,
        vapid_private_key=settings.vapid_private_key,
        vapid_claims={"sub": settings.vapid_subject},
    )


web_sender = _webpush


async def notify(player_ids: Iterable[str], title: str, body: str, url: str) -> None:
    """Send to every device of these players. Devices the push services say are gone are forgotten."""
    ids = list(dict.fromkeys(player_ids))
    if not ids:
        return
    targets = await PushTarget.find({"player_id": {"$in": ids}}).to_list()
    expo = [t for t in targets if t.kind == "expo"]
    web = [t for t in targets if t.kind == "web"]
    try:
        await _send_expo(expo, title, body, url)
    except Exception:
        logger.exception("Expo push failed")
    if web and settings.vapid_private_key:
        await _send_web(web, title, body, url)


async def _send_expo(targets: list[PushTarget], title: str, body: str, url: str) -> None:
    if not targets:
        return
    messages = [{"to": t.token, "title": title, "body": body, "data": {"url": url}, "sound": "default"}
                for t in targets]
    async with httpx.AsyncClient(timeout=15, transport=expo_transport) as c:
        r = await c.post(EXPO_PUSH_URL, json=messages)
    r.raise_for_status()
    tickets = r.json().get("data", [])
    for target, ticket in zip(targets, tickets):
        if ticket.get("status") == "error" and (ticket.get("details") or {}).get("error") == "DeviceNotRegistered":
            await target.delete()


async def _send_web(targets: list[PushTarget], title: str, body: str, url: str) -> None:
    payload = json.dumps({"title": title, "body": body, "url": url})
    for target in targets:
        try:
            await asyncio.to_thread(web_sender, json.loads(target.token), payload)
        except Exception as e:  # pywebpush raises WebPushException carrying the response
            status = getattr(getattr(e, "response", None), "status_code", None)
            if status in (404, 410):
                await target.delete()
            else:
                logger.warning("Web push failed: %s", e)
