"""Fill in oracle id, canonical name, type line, mana value and colour identity from Scryfall."""
import logging

import httpx

from app.models.decklist import DeckCard
from app.services.decklists.common import normalize_card_name

logger = logging.getLogger(__name__)

COLLECTION_URL = "https://api.scryfall.com/cards/collection"
BATCH = 75  # Scryfall's per-request maximum for /cards/collection
HEADERS = {"User-Agent": "PodPal/1.0", "Accept": "application/json"}


def _by_id(card: DeckCard) -> dict:
    if card.scryfall_id:
        return {"id": card.scryfall_id}
    return _by_name(card)


def _by_name(card: DeckCard) -> dict:
    return {"name": card.name.split(" // ")[0]}


def faces_have(field: str, faces: list[dict]) -> bool:
    return len(faces) > 1 and all(f.get(field) is not None for f in faces)


def _apply(card: DeckCard, found: dict, keep_printing: bool) -> None:
    faces = found.get("card_faces") or []
    if not keep_printing or not card.scryfall_id:
        card.scryfall_id = found.get("id") or card.scryfall_id
    card.oracle_id = found.get("oracle_id") or (faces[0].get("oracle_id") if faces else None)
    if found.get("name"):
        card.name = found["name"]
        card.name_key = normalize_card_name(found["name"])
    card.type_line = found.get("type_line") or (faces[0].get("type_line") if faces else None)
    if found.get("cmc") is not None:
        card.mana_value = float(found["cmc"])
    card.color_identity = list(found.get("color_identity") or [])
    card.layout = found.get("layout")
    if found.get("mana_cost") is not None and not faces_have("mana_cost", faces):
        card.mana_cost = found.get("mana_cost") or None
    else:
        costs = [f.get("mana_cost") or "" for f in faces]
        card.mana_cost = " // ".join(costs) if any(costs) else (found.get("mana_cost") or None)
    colors = found.get("colors")
    if colors is None:
        colors = sorted({c for f in faces for c in (f.get("colors") or [])})
    card.colors = list(colors)
    card.produced_mana = list(found.get("produced_mana") or [])
    card.game_changer = bool(found.get("game_changer"))
    card.keywords = list(found.get("keywords") or [])
    if found.get("oracle_text") is not None:
        card.oracle_text = found["oracle_text"]
    elif faces:
        card.oracle_text = "\n//\n".join(f.get("oracle_text") or "" for f in faces)
    if not card.set_code and found.get("set"):
        card.set_code = found["set"]
    if not card.collector_number and found.get("collector_number"):
        card.collector_number = found["collector_number"]


async def _lookup(cards: list[DeckCard], identifier, client: httpx.AsyncClient, keep_printing: bool) -> None:
    for start in range(0, len(cards), BATCH):
        chunk = cards[start:start + BATCH]
        try:
            response = await client.post(
                COLLECTION_URL,
                json={"identifiers": [identifier(c) for c in chunk]},
                headers=HEADERS,
            )
            response.raise_for_status()
            found = response.json().get("data") or []
        except (httpx.HTTPError, ValueError) as exc:
            logger.warning("Scryfall collection lookup failed: %s", exc)
            continue
        by_id = {f.get("id"): f for f in found}
        by_name: dict[str, dict] = {}
        for f in found:
            key = normalize_card_name(f.get("name", ""))
            by_name.setdefault(key, f)
            by_name.setdefault(key.split(" // ")[0], f)
        for card in chunk:
            match = by_id.get(card.scryfall_id) if card.scryfall_id else None
            if match is None:
                match = by_name.get(card.name_key) or by_name.get(card.name_key.split(" // ")[0])
            if match is not None:
                _apply(card, match, keep_printing)


async def enrich_cards(cards: list[DeckCard], client: httpx.AsyncClient) -> None:
    """Best effort: a Scryfall hiccup leaves the cards as the source gave them.

    Looks cards up by printing first; any printing Scryfall doesn't know (some
    Secret Lair variants on Moxfield) is looked up again by name, keeping the
    source's printing id.
    """
    await _lookup(cards, _by_id, client, keep_printing=False)
    missing = [c for c in cards if not c.oracle_id and c.scryfall_id]
    if missing:
        await _lookup(missing, _by_name, client, keep_printing=True)
