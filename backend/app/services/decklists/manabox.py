"""ManaBox shared decks: https://manabox.app/decks/<id>.

The share page is rendered on the server (Astro). The whole deck is in the `props`
attribute of the page's deck island, in Astro's serialised form: every value is a
`[type, value]` pair (0 plain, 1 array).
"""
import html
import json
import re
from typing import Any

import httpx

from app.services.decklists.common import DecklistError, ParsedDeck, make_card, merge_duplicates

# From ManaBox's own page script (enum BoardCategory).
BOARDS = {
    0: "commander",
    1: "oathbreaker",
    2: "signature_spell",
    3: "mainboard",
    4: "sideboard",
    5: "maybeboard",
}

_PROPS = re.compile(r'\sprops="([^"]*)"')
_SCRYFALL_ID = re.compile(r"/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.(?:jpg|png)")


def _revive(value: Any) -> Any:
    if not isinstance(value, list) or not value:
        return value
    if len(value) == 1:
        return None
    kind, inner = value[0], value[1]
    if kind == 0:
        if isinstance(inner, dict):
            return {k: _revive(v) for k, v in inner.items()}
        return inner
    if kind == 1:
        return [_revive(v) for v in inner]
    return inner


def _find_deck(page: str) -> dict:
    for match in _PROPS.finditer(page):
        raw = html.unescape(match.group(1))
        if '"deck"' not in raw:
            continue
        try:
            props = json.loads(raw)
        except ValueError:
            continue
        deck = _revive(props.get("deck"))
        if isinstance(deck, dict) and isinstance(deck.get("cards"), list):
            return deck
    raise DecklistError("ManaBox couldn't find that deck. Check it's shared as a link.", 404)


def _scryfall_id(card: dict) -> str | None:
    for image in card.get("images") or []:
        for url in (image or {}).values():
            if isinstance(url, str):
                found = _SCRYFALL_ID.search(url)
                if found:
                    return found.group(1)
    return None


def parse_manabox_page(page: str, deck_id: str, url: str) -> ParsedDeck:
    deck = _find_deck(page)
    cards = []
    for card in deck["cards"]:
        if not card or not card.get("name"):
            continue
        board = BOARDS.get(card.get("boardCategory"), "mainboard")
        variant = str(card.get("variant") or "").lower()
        cards.append(make_card(
            name=card["name"],
            quantity=card.get("quantity") or 1,
            board=board,
            scryfall_id=_scryfall_id(card),
            set_code=card.get("setId"),
            collector_number=card.get("collectorNumber"),
            foil=variant in ("foil", "etched"),
        ))
    if not cards:
        raise DecklistError("That ManaBox deck has no cards.", 422)
    return ParsedDeck(
        source="manabox",
        source_deck_id=deck_id,
        url=url,
        name=deck.get("name"),
        cards=merge_duplicates(cards),
    )


async def fetch_manabox(deck_id: str, url: str, client: httpx.AsyncClient) -> ParsedDeck:
    response = await client.get(url, headers={"User-Agent": "PodPal", "Accept": "text/html"})
    if response.status_code == 404:
        raise DecklistError("ManaBox couldn't find that deck. Check it's shared as a link.", 404)
    if response.status_code != 200:
        raise DecklistError(f"ManaBox answered {response.status_code}.", 502)
    return parse_manabox_page(response.text, deck_id, url)
