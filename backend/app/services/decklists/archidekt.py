"""Archidekt decks: https://archidekt.com/decks/<id>/<slug>.

Archidekt's site reads decks from its public JSON API at
https://archidekt.com/api/decks/<id>/. Each card line names its categories; the deck's
own category list says which of those are left out of the deck (Maybeboard, Sideboard,
or any the owner made) and which are premier (Commander).
"""
import httpx

from app.services.decklists.common import DecklistError, ParsedDeck, make_card, merge_duplicates

API_URL = "https://archidekt.com/api/decks/{deck_id}/"


def _board(entry: dict, excluded: set[str], premier: set[str]) -> str:
    names = [c for c in entry.get("categories") or [] if isinstance(c, str)]
    if entry.get("companion"):
        return "companion"
    left_out = [c for c in names if c in excluded]
    if left_out:
        return "sideboard" if any(c.lower() == "sideboard" for c in left_out) else "maybeboard"
    if any(c in premier or c.lower() == "commander" for c in names):
        return "commander"
    return "mainboard"


def parse_archidekt_deck(data: dict, deck_id: str, url: str) -> ParsedDeck:
    entries = data.get("cards")
    if not isinstance(entries, list):
        raise DecklistError("Archidekt sent something that isn't a deck.", 502)
    excluded: set[str] = set()
    premier: set[str] = set()
    for category in data.get("categories") or []:
        name = (category or {}).get("name")
        if not name:
            continue
        if category.get("includedInDeck") is False:
            excluded.add(name)
        if category.get("isPremier"):
            premier.add(name)

    cards = []
    for entry in entries:
        if not entry or entry.get("deletedAt"):
            continue
        card = entry.get("card") or {}
        oracle = card.get("oracleCard") or {}
        name = oracle.get("name")
        if not name:
            continue
        modifier = str(entry.get("modifier") or "").lower()
        cards.append(make_card(
            name=name,
            quantity=entry.get("quantity") or 1,
            board=_board(entry, excluded, premier),
            scryfall_id=card.get("uid"),
            set_code=(card.get("edition") or {}).get("editioncode"),
            collector_number=card.get("collectorNumber"),
            foil=modifier in ("foil", "etched"),
        ))
    if not cards:
        raise DecklistError("That Archidekt deck has no cards.", 422)
    return ParsedDeck(
        source="archidekt",
        source_deck_id=deck_id,
        url=url,
        name=data.get("name"),
        cards=merge_duplicates(cards),
        bracket=_bracket(data.get("edhBracket")),
    )


def _bracket(value) -> int | None:
    try:
        number = int(value)
    except (TypeError, ValueError):
        return None
    return number if 1 <= number <= 5 else None


async def fetch_archidekt(deck_id: str, url: str, client: httpx.AsyncClient) -> ParsedDeck:
    response = await client.get(
        API_URL.format(deck_id=deck_id),
        headers={"User-Agent": "PodPal", "Accept": "application/json"},
    )
    if response.status_code in (401, 403, 404):
        raise DecklistError("Archidekt couldn't find that deck. Check it's public or unlisted.", 404)
    if response.status_code != 200:
        raise DecklistError(f"Archidekt answered {response.status_code}.", 502)
    try:
        data = response.json()
    except ValueError:
        raise DecklistError("Archidekt sent something that isn't a deck.", 502)
    return parse_archidekt_deck(data, deck_id, url)
