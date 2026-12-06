"""Moxfield decks: https://moxfield.com/decks/<publicId>.

Moxfield has no public API. Its site reads decks from
https://api2.moxfield.com/v3/decks/all/<publicId>, which sits behind Cloudflare: requests
are turned away (403) unless they carry a User-Agent Moxfield has approved for the
developer. Set MOXFIELD_USER_AGENT to that string.
"""
import httpx

from app.config import settings
from app.services.decklists.common import DecklistError, ParsedDeck, make_card, merge_duplicates

API_URL = "https://api2.moxfield.com/v3/decks/all/{deck_id}"

BOARDS = {
    "commanders": "commander",
    "mainboard": "mainboard",
    "sideboard": "sideboard",
    "maybeboard": "maybeboard",
    "companions": "companion",
    "signatureSpells": "signature_spell",
    "attractions": "attraction",
    "stickers": "sticker",
    "contraptions": "contraption",
    "planes": "plane",
    "schemes": "scheme",
}
SKIPPED_BOARDS = {"tokens"}


def parse_moxfield_deck(data: dict, deck_id: str, url: str) -> ParsedDeck:
    boards = data.get("boards")
    if not isinstance(boards, dict):
        raise DecklistError("Moxfield sent something that isn't a deck.", 502)
    cards = []
    for board_name, board in boards.items():
        if board_name in SKIPPED_BOARDS or not isinstance(board, dict):
            continue
        board_key = BOARDS.get(board_name, board_name)
        for entry in (board.get("cards") or {}).values():
            card = (entry or {}).get("card") or {}
            if not card.get("name"):
                continue
            finish = str(entry.get("finish") or "").lower()
            cards.append(make_card(
                name=card["name"],
                quantity=entry.get("quantity") or 1,
                board=board_key,
                scryfall_id=card.get("scryfall_id"),
                set_code=card.get("set"),
                collector_number=card.get("cn"),
                foil=bool(entry.get("isFoil")) or finish in ("foil", "etched"),
            ))
    if not cards:
        raise DecklistError("That Moxfield deck has no cards.", 422)
    return ParsedDeck(
        source="moxfield",
        source_deck_id=deck_id,
        url=url,
        name=data.get("name"),
        cards=merge_duplicates(cards),
        bracket=_bracket(data.get("bracket")),
        auto_bracket=_bracket(data.get("autoBracket")),
    )


def _bracket(value) -> int | None:
    try:
        number = int(value)
    except (TypeError, ValueError):
        return None
    return number if 1 <= number <= 5 else None


async def fetch_moxfield(deck_id: str, url: str, client: httpx.AsyncClient) -> ParsedDeck:
    response = await client.get(
        API_URL.format(deck_id=deck_id),
        headers={"User-Agent": settings.moxfield_user_agent or "PodPal", "Accept": "application/json"},
    )
    if response.status_code == 403:
        raise DecklistError("Moxfield turned PodPal away.", 502)
    if response.status_code == 404:
        raise DecklistError("Moxfield couldn't find that deck. Check it's public or unlisted.", 404)
    if response.status_code != 200:
        raise DecklistError(f"Moxfield answered {response.status_code}.", 502)
    try:
        data = response.json()
    except ValueError:
        raise DecklistError("Moxfield sent something that isn't a deck.", 502)
    return parse_moxfield_deck(data, deck_id, url)
