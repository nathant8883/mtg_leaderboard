"""Shared shapes and helpers for decklist sources."""
import re
import unicodedata
from dataclasses import dataclass, field
from typing import Optional

from app.models.decklist import DeckCard


class DecklistError(Exception):
    """A link that can't be read; the message is shown to the player."""

    def __init__(self, message: str, status_code: int = 400):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


@dataclass
class ParsedDeck:
    source: str
    source_deck_id: str
    url: str
    name: Optional[str]
    cards: list[DeckCard] = field(default_factory=list)
    bracket: Optional[int] = None
    auto_bracket: Optional[int] = None


_SPACES = re.compile(r"\s+")
_FACES = re.compile(r"\s*/{1,2}\s*")


def normalize_card_name(name: str) -> str:
    """Name key for matching a card across sources and versions.

    Folds accents (Lim-Dûl → lim-dul), lower-cases, collapses spaces and writes
    faces as "a // b".
    """
    folded = unicodedata.normalize("NFKD", name)
    folded = "".join(ch for ch in folded if not unicodedata.combining(ch))
    folded = folded.replace("’", "'").replace("‘", "'")
    folded = _SPACES.sub(" ", folded).strip().lower()
    return _FACES.sub(" // ", folded)


def make_card(
    name: str,
    quantity: int,
    board: str,
    scryfall_id: Optional[str] = None,
    set_code: Optional[str] = None,
    collector_number: Optional[str] = None,
    foil: bool = False,
) -> DeckCard:
    name = _SPACES.sub(" ", name).strip()
    return DeckCard(
        name=name,
        name_key=normalize_card_name(name),
        quantity=int(quantity),
        board=board,
        scryfall_id=scryfall_id or None,
        set_code=(set_code or None) and set_code.lower(),
        collector_number=collector_number or None,
        foil=foil,
    )


def merge_duplicates(cards: list[DeckCard]) -> list[DeckCard]:
    """One line per (board, card): sources can list several printings of one card."""
    merged: dict[tuple[str, str], DeckCard] = {}
    for card in cards:
        key = (card.board, card.name_key)
        if key in merged:
            merged[key].quantity += card.quantity
        else:
            merged[key] = card.model_copy()
    return list(merged.values())
