"""Card salt from EDHREC's salt ranking (every card, saltiest first), refreshed monthly.

`settings.edhrec_card_salt` off: no request ever goes to EDHREC and nothing stored is read (the
same switch turns off commander synergy, see commander_synergy.py).
"""
import logging
from datetime import datetime, timedelta
from typing import Iterable, Optional

import httpx

from app.config import settings
from app.models.power_data import CardSalt
from app.services.decklists.common import normalize_card_name
from app.services.power.data_refresh import is_due, mark_refreshed, replace_all

logger = logging.getLogger(__name__)

SALT_FIRST_PAGE = "https://json.edhrec.com/pages/top/salt.json"
SALT_PAGE_BASE = "https://json.edhrec.com/pages/"
HEADERS = {"User-Agent": "PodPal/1.0", "Accept": "application/json"}
REFRESH_KEY = "card_salt"
REFRESH_EVERY = timedelta(days=30)


def _front(key: str) -> str:
    return key.split(" // ")[0]


def page_cards(page: dict) -> tuple[list[tuple[str, float]], Optional[str]]:
    """(name, salt) pairs and the next page's `more`, from the first page's shape or a later one's."""
    if "container" in page:
        page = page["container"]["json_dict"]["cardlists"][0]
    cards = [(c["name"], float(c["salt"])) for c in page.get("cardviews") or []
             if c.get("name") and c.get("salt") is not None]
    return cards, page.get("more") or None


async def _download(client: httpx.AsyncClient) -> list[tuple[str, float]]:
    found: list[tuple[str, float]] = []
    url: Optional[str] = SALT_FIRST_PAGE
    while url:
        response = await client.get(url, headers=HEADERS)
        response.raise_for_status()
        cards, more = page_cards(response.json())
        found.extend(cards)
        url = SALT_PAGE_BASE + more if more else None
    return found


async def refresh_salt_if_due(now: Optional[datetime] = None, client: Optional[httpx.AsyncClient] = None) -> bool:
    """Pull every salt page and rebuild `card_salt` when 30 days have passed (or none is stored)."""
    if not settings.edhrec_card_salt:
        return False
    now = now or datetime.utcnow()
    if not await is_due(REFRESH_KEY, REFRESH_EVERY, CardSalt, now):
        return False
    own = client is None
    client = client or httpx.AsyncClient(timeout=30.0, follow_redirects=True)
    try:
        cards = await _download(client)
    finally:
        if own:
            await client.aclose()
    docs: dict[str, CardSalt] = {}
    for name, salt in cards:
        key = normalize_card_name(name)
        if key not in docs:  # saltiest first, so the first seen stays
            docs[key] = CardSalt(name_key=key, salt=salt, front_key=_front(key) if " // " in key else None)
    await replace_all(CardSalt, list(docs.values()))
    await mark_refreshed(REFRESH_KEY, now)
    logger.info("Card salt refreshed: %d cards", len(docs))
    return True


async def salt_for(names: Iterable[str]) -> dict[str, float]:
    """Salt by the names as given; a double-faced card also matches on its front face."""
    if not settings.edhrec_card_salt:
        return {}
    wanted = {name: normalize_card_name(name) for name in names if name}
    keys = set(wanted.values()) | {_front(k) for k in wanted.values()}
    if not keys:
        return {}
    found = await CardSalt.find({"$or": [{"name_key": {"$in": list(keys)}},
                                         {"front_key": {"$in": list(keys)}}]}).to_list()
    by_name = {c.name_key: c.salt for c in found}
    by_front = {c.front_key: c.salt for c in found if c.front_key}
    out: dict[str, float] = {}
    for name, key in wanted.items():
        for table, k in ((by_name, key), (by_name, _front(key)), (by_front, key), (by_front, _front(key))):
            if k in table:
                out[name] = table[k]
                break
    return out
