"""Link a deck to its Moxfield / ManaBox / Archidekt list, refresh it, keep versions."""
import logging
from datetime import datetime, timedelta
from typing import Optional

import httpx
from pymongo.errors import DuplicateKeyError

from app.models.decklist import DeckList, DeckListVersion
from app.models.player import Deck
from app.services.decklists.archidekt import fetch_archidekt
from app.services.decklists.common import DecklistError, ParsedDeck
from app.services.decklists.links import parse_link
from app.services.decklists.manabox import fetch_manabox
from app.services.decklists.moxfield import fetch_moxfield
from app.services.decklists.scryfall_cards import enrich_cards
from app.services.decklists.versions import diff_cards
from app.services.power import pod_power

logger = logging.getLogger(__name__)

REFRESH_EVERY = timedelta(days=7)
RETRY_AFTER_FAILURE = timedelta(days=1)

FETCHERS = {"moxfield": fetch_moxfield, "manabox": fetch_manabox, "archidekt": fetch_archidekt}


def _client() -> httpx.AsyncClient:
    return httpx.AsyncClient(timeout=30.0, follow_redirects=True)


async def pull(url: str, client: Optional[httpx.AsyncClient] = None) -> ParsedDeck:
    """Read the deck behind a link, with Scryfall ids filled in."""
    source, deck_id, canonical = parse_link(url)
    own = client is None
    client = client or _client()
    try:
        try:
            parsed = await FETCHERS[source](deck_id, canonical, client)
        except httpx.HTTPError as exc:
            raise DecklistError(f"Couldn't reach {source.title()}: {exc.__class__.__name__}.", 502)
        await enrich_cards(parsed.cards, client)
        return parsed
    finally:
        if own:
            await client.aclose()


async def _save_pull(deck_list: DeckList, parsed: ParsedDeck, now: datetime) -> DeckList:
    added, removed = diff_cards(deck_list.cards, parsed.cards)
    deck_list.source = parsed.source
    deck_list.url = parsed.url
    deck_list.source_deck_id = parsed.source_deck_id
    deck_list.source_name = parsed.name
    deck_list.source_bracket = parsed.bracket
    deck_list.source_auto_bracket = parsed.auto_bracket
    deck_list.cards = parsed.cards
    deck_list.last_checked_at = now
    deck_list.next_check_at = now + REFRESH_EVERY
    deck_list.last_error = None
    deck_list.last_error_at = None
    if added or removed:
        await DeckListVersion(
            deck_id=deck_list.deck_id,
            number=deck_list.version + 1,
            created_at=now,
            source=parsed.source,
            url=parsed.url,
            cards=parsed.cards,
            added=added,
            removed=removed,
        ).insert()
        deck_list.version += 1
        deck_list.last_changed_at = now
    await deck_list.save()
    if added or removed:
        pod_power.clear()
    return deck_list


async def link_deck(deck: Deck, url: str, client: Optional[httpx.AsyncClient] = None,
                    now: Optional[datetime] = None) -> DeckList:
    """Link (or re-link) a deck to a list. The first pull is version 1."""
    parsed = await pull(url, client)
    now = now or datetime.utcnow()
    deck_id = str(deck.id)
    existing = await DeckList.find_one(DeckList.deck_id == deck_id)
    if existing:
        return await _save_pull(existing, parsed, now)

    await DeckListVersion(
        deck_id=deck_id, number=1, created_at=now, source=parsed.source, url=parsed.url, cards=parsed.cards,
    ).insert()
    deck_list = DeckList(
        deck_id=deck_id,
        player_id=deck.player_id,
        source=parsed.source,
        url=parsed.url,
        source_deck_id=parsed.source_deck_id,
        source_name=parsed.name,
        source_bracket=parsed.bracket,
        source_auto_bracket=parsed.auto_bracket,
        cards=parsed.cards,
        version=1,
        linked_at=now,
        last_checked_at=now,
        last_changed_at=now,
        next_check_at=now + REFRESH_EVERY,
    )
    await deck_list.insert()
    pod_power.clear()
    return deck_list


async def refresh_list(deck_list: DeckList, client: Optional[httpx.AsyncClient] = None,
                       now: Optional[datetime] = None) -> DeckList:
    """Pull the list again; a changed list becomes a new version. Failures are kept on the list."""
    now = now or datetime.utcnow()
    try:
        parsed = await pull(deck_list.url, client)
    except DecklistError as exc:
        deck_list.last_error = exc.message
        deck_list.last_error_at = now
        deck_list.next_check_at = now + RETRY_AFTER_FAILURE
        await deck_list.save()
        raise
    try:
        return await _save_pull(deck_list, parsed, now)
    except DuplicateKeyError:
        # Another refresh of the same list saved this version first.
        fresh = await DeckList.get(deck_list.id)
        return fresh or deck_list


async def refresh_due(now: Optional[datetime] = None, client: Optional[httpx.AsyncClient] = None) -> int:
    """Refresh every list whose next check has come. Returns how many were checked."""
    now = now or datetime.utcnow()
    due = await DeckList.find(DeckList.next_check_at <= now).to_list()
    own = client is None
    client = client or _client()
    try:
        for deck_list in due:
            try:
                await refresh_list(deck_list, client, now)
            except DecklistError as exc:
                logger.info("Decklist refresh failed for deck %s: %s", deck_list.deck_id, exc.message)
            except Exception:
                logger.exception("Decklist refresh crashed for deck %s", deck_list.deck_id)
    finally:
        if own:
            await client.aclose()
    return len(due)


async def delete_for_deck(deck_id: str) -> None:
    await DeckList.find(DeckList.deck_id == deck_id).delete()
    await DeckListVersion.find(DeckListVersion.deck_id == deck_id).delete()
    pod_power.clear()
