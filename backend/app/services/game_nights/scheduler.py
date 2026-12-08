"""Background loop: send each night's reminder and wrap it up once it is over."""
import asyncio
import logging
from datetime import datetime
from typing import Optional

from app.models.game_night import GameNight, utcnow
from app.services.game_nights import effects

logger = logging.getLogger(__name__)

WAKE_EVERY_SECONDS = 60


async def tick(now: Optional[datetime] = None) -> None:
    now = now or utcnow()
    due_reminders = await GameNight.find({
        "cancelled_at": None, "wrapped_at": None, "reminder_sent_at": None,
        "starts_at": {"$lte": now + effects.REMIND_BEFORE},
        "ends_at": {"$gte": now},
    }).to_list()
    for night in due_reminders:
        await effects.send_reminder(night)

    due_wraps = await GameNight.find({
        "cancelled_at": None, "wrapped_at": None,
        "ends_at": {"$lte": now - effects.WRAP_AFTER},
    }).to_list()
    for night in due_wraps:
        await effects.wrap(night)


async def run_forever() -> None:
    while True:
        try:
            await tick()
        except asyncio.CancelledError:
            raise
        except Exception:
            logger.exception("Game night loop failed")
        await asyncio.sleep(WAKE_EVERY_SECONDS)
