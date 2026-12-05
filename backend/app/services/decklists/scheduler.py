"""Background loop: refresh linked decklists when they come due (weekly per list)."""
import asyncio
import logging

from app.services.decklists.sync import refresh_due

logger = logging.getLogger(__name__)

WAKE_EVERY_SECONDS = 60 * 60


async def run_forever() -> None:
    while True:
        try:
            checked = await refresh_due()
            if checked:
                logger.info("Refreshed %d linked decklists", checked)
        except asyncio.CancelledError:
            raise
        except Exception:
            logger.exception("Decklist refresh loop failed")
        await asyncio.sleep(WAKE_EVERY_SECONDS)
