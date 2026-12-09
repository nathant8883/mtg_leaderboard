"""Commander synergy from EDHREC: how on-theme a list is for its commander.

EDHREC's commander page (`json.edhrec.com/pages/commanders/<slug>.json`) lists a few hundred
cards under `container.json_dict.cardlists[].cardviews[]`, each with a `synergy`: the share of
this commander's decks that play the card less the share of all decks of the same colours that
do (0.25 is +25%, from -1 to 1). A partner pair, or a commander and its Background, has its own
page; a pair asked for in the other order answers `{"redirect": "/commanders/<slug>"}`, and a
commander EDHREC doesn't know answers 403.

Each page is kept in `commander_synergy`, fetched when a list with that commander is scored and
again once it is 30 days old. `settings.edhrec_card_salt` off: no request goes to EDHREC,
nothing stored is read, and every list's synergy is absent.

Deck synergy (`deck_synergy`) is the 10% trimmed mean of the synergy of the main deck's
spells, one value per copy, lands and the commander(s) left out:

- A card the page doesn't list counts 0, neither on- nor off-theme. EDHREC lists the cards most
  played with the commander and the most synergistic ones, so an unlisted card is one few of
  its decks play, and 0 is the honest guess between a niche on-theme card (above 0) and a
  staple it plays less than other decks (below 0). A list of unknown cards drifts towards 0;
  it is never pushed below it by cards EDHREC hasn't seen.
- Trimming a tenth from each end keeps a handful of signature cards (+60% each) or oddballs
  from deciding the number, while still counting every other card in the deck.
- Lands are left out because EDHREC scores basics and colour-fixing lands by colour, not
  theme, and the commander is the theme itself.
"""
import asyncio
import logging
import re
from datetime import datetime, timedelta
from typing import Iterable, Optional

import httpx

from app.config import settings
from app.models.decklist import DeckCard
from app.models.power_data import CommanderSynergy, SynergyCard
from app.services.decklists.common import normalize_card_name
from app.services.decklists.stats import is_land, played

logger = logging.getLogger(__name__)

PAGE_BASE = "https://json.edhrec.com/pages"
HEADERS = {"User-Agent": "PodPal/1.0", "Accept": "application/json"}
REFRESH_EVERY = timedelta(days=30)
TRIM = 0.1  # the share of spells left out at each end of the trimmed mean
MISSING = (403, 404)  # EDHREC has no page for the commander

_NOT_SLUG = re.compile(r"[^a-z0-9\s-]")
_DASHES = re.compile(r"[\s-]+")


def _front(key: str) -> str:
    return key.split(" // ")[0]


def _name_slug(name: str) -> str:
    """EDHREC's slug for one card: its front face, accents folded, punctuation dropped, dashes for spaces."""
    plain = _NOT_SLUG.sub("", _front(normalize_card_name(name)))
    return _DASHES.sub("-", plain).strip("-")


def commander_slug(names: Iterable[str]) -> Optional[str]:
    """The page's slug for a list's commander(s); a pair in alphabetical order (EDHREC redirects
    the other order). None without a commander."""
    slugs = sorted({_name_slug(n) for n in names if n and _name_slug(n)})
    return "-".join(slugs) if slugs else None


def list_slug(cards: Iterable[DeckCard]) -> Optional[str]:
    return commander_slug(c.name for c in cards if c.board == "commander")


def page_synergy(page: dict) -> list[tuple[str, float]]:
    """(name, synergy) for every card on a commander page, the first listing of each kept."""
    found: dict[str, float] = {}
    lists = ((page.get("container") or {}).get("json_dict") or {}).get("cardlists") or []
    for cardlist in lists:
        for card in cardlist.get("cardviews") or []:
            name, synergy = card.get("name"), card.get("synergy")
            if name and synergy is not None and name not in found:
                found[name] = float(synergy)
    return list(found.items())


async def fetch_page(slug: str, client: httpx.AsyncClient) -> Optional[dict]:
    """The commander page, following one redirect; None when EDHREC has no page."""
    url = f"{PAGE_BASE}/commanders/{slug}.json"
    for _ in range(2):
        response = await client.get(url, headers=HEADERS)
        if response.status_code in MISSING:
            return None
        response.raise_for_status()
        page = response.json()
        redirect = page.get("redirect") if isinstance(page, dict) else None
        if not redirect:
            return page
        url = f"{PAGE_BASE}{redirect}.json"
    return None


def _cards(page: Optional[dict]) -> list[SynergyCard]:
    cards = []
    for name, synergy in page_synergy(page) if page else []:
        key = normalize_card_name(name)
        cards.append(SynergyCard(name_key=key, synergy=synergy, front_key=_front(key) if " // " in key else None))
    return cards


def _table(cards: list[SynergyCard]) -> dict[str, float]:
    """name key → synergy, front faces included."""
    out = {c.front_key: c.synergy for c in cards if c.front_key}
    out.update({c.name_key: c.synergy for c in cards})
    return out


def page_table(page: dict) -> dict[str, float]:
    """A commander page as the table `deck_synergy` reads."""
    return _table(_cards(page))


def _document(slug: str, page: Optional[dict], now: datetime) -> CommanderSynergy:
    return CommanderSynergy(slug=slug, found=page is not None, cards=_cards(page), fetched_at=now)


async def _store(doc: CommanderSynergy) -> None:
    await CommanderSynergy.get_pymongo_collection().replace_one(
        {"slug": doc.slug}, doc.model_dump(exclude={"id", "revision_id"}), upsert=True)


async def fetch(slug: str, client: httpx.AsyncClient, now: datetime) -> CommanderSynergy:
    """Pull one commander's page and keep it."""
    doc = _document(slug, await fetch_page(slug, client), now)
    await _store(doc)
    return doc




async def synergy_tables(slugs: Iterable[Optional[str]], now: Optional[datetime] = None,
                         client: Optional[httpx.AsyncClient] = None) -> dict[str, Optional[dict[str, float]]]:
    """Each slug's synergy table, fetching the ones not kept or 30 days old. A slug EDHREC has no
    page for maps to None; with the setting off, or a fetch that fails with nothing kept, it is
    left out."""
    if not settings.edhrec_card_salt:
        return {}
    wanted = sorted({s for s in slugs if s})
    if not wanted:
        return {}
    now = now or datetime.utcnow()
    kept = {d.slug: d for d in await CommanderSynergy.find({"slug": {"$in": wanted}}).to_list()}
    due = [s for s in wanted if s not in kept or now - kept[s].fetched_at > REFRESH_EVERY]
    if due:
        own = client is None
        client = client or httpx.AsyncClient(timeout=30.0, follow_redirects=True)
        try:
            for slug in due:
                try:
                    kept[slug] = await fetch(slug, client, now)
                except httpx.HTTPError as exc:  # keep an old page, if any, until EDHREC answers
                    logger.warning("EDHREC synergy for %s failed: %s", slug, exc)
        finally:
            if own:
                await client.aclose()
    return {slug: (_table(doc.cards) if doc.found else None) for slug, doc in kept.items()}


async def refresh_synergy_if_due(now: Optional[datetime] = None, client: Optional[httpx.AsyncClient] = None,
                                 pause: float = 3.0) -> bool:
    """Pull again every kept page that is 30 days old, `pause` seconds apart. True when any was."""
    if not settings.edhrec_card_salt:
        return False
    now = now or datetime.utcnow()
    stale = await CommanderSynergy.find({"fetched_at": {"$lt": now - REFRESH_EVERY}}).to_list()
    if not stale:
        return False
    own = client is None
    client = client or httpx.AsyncClient(timeout=30.0, follow_redirects=True)
    refreshed = 0
    try:
        for i, doc in enumerate(stale):
            if i and pause:
                await asyncio.sleep(pause)
            try:
                await fetch(doc.slug, client, now)
                refreshed += 1
            except httpx.HTTPError as exc:
                logger.warning("EDHREC synergy for %s failed: %s", doc.slug, exc)
    finally:
        if own:
            await client.aclose()
    logger.info("Commander synergy refreshed: %d pages", refreshed)
    return refreshed > 0


def card_synergy(card: DeckCard, table: dict[str, float]) -> float:
    """The card's synergy on the commander's page; 0 when the page doesn't list it."""
    key = card.name_key or normalize_card_name(card.name)
    for k in (key, _front(key)):
        if k in table:
            return table[k]
    return 0.0


def deck_synergy(cards: Iterable[DeckCard], table: Optional[dict[str, float]]) -> Optional[float]:
    """The 10% trimmed mean of the spells' synergy (see the module's docstring); None without a
    table or without spells."""
    if table is None:
        return None
    values = sorted(card_synergy(c, table) for c in played(cards)
                    if c.board != "commander" and not is_land(c) for _ in range(max(c.quantity, 0)))
    if not values:
        return None
    cut = int(len(values) * TRIM)
    kept = values[cut:len(values) - cut] or values
    return sum(kept) / len(kept)
