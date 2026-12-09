"""Background loop: refresh linked decklists when they come due (weekly per list), then the
card data behind deck power, any bracket left by older rules, and the combo odds that go with them."""
import asyncio
import logging

from app.services.decklists.bracket import refresh_stale_brackets
from app.services.decklists.sync import refresh_due
from app.services.power import pod_power
from app.services.power.card_roles import refresh_roles_if_due
from app.services.power.card_salt import refresh_salt_if_due
from app.services.power.combo_odds import refresh_stale_combo_odds
from app.services.power.commander_synergy import refresh_synergy_if_due

logger = logging.getLogger(__name__)

WAKE_EVERY_SECONDS = 60 * 60


async def wake() -> None:
    """One pass. Each step runs even when an earlier one failed."""
    changed = False
    try:
        checked = await refresh_due()
        if checked:
            logger.info("Refreshed %d linked decklists", checked)
    except asyncio.CancelledError:
        raise
    except Exception:
        logger.exception("Decklist refresh failed")
    try:
        changed |= bool(await refresh_roles_if_due())
    except asyncio.CancelledError:
        raise
    except Exception:
        logger.exception("Card roles refresh failed")
    try:
        changed |= bool(await refresh_salt_if_due())
    except asyncio.CancelledError:
        raise
    except Exception:
        logger.exception("Card salt refresh failed")
    try:
        changed |= bool(await refresh_synergy_if_due())
    except asyncio.CancelledError:
        raise
    except Exception:
        logger.exception("Commander synergy refresh failed")
    try:
        saved = await refresh_stale_brackets()
        if saved:
            logger.info("Recomputed %d brackets", saved)
            changed = True
    except asyncio.CancelledError:
        raise
    except Exception:
        logger.exception("Stale bracket sweep failed")
    try:
        worked_out = await refresh_stale_combo_odds()
        if worked_out:
            logger.info("Worked out combo odds for %d lists", worked_out)
            changed = True
    except asyncio.CancelledError:
        raise
    except Exception:
        logger.exception("Combo odds sweep failed")
    if changed:
        pod_power.clear()


async def run_forever() -> None:
    while True:
        await wake()
        await asyncio.sleep(WAKE_EVERY_SECONDS)
