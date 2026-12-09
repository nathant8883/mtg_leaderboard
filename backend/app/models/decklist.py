"""Decklists pulled from Moxfield / ManaBox / Archidekt links, and their version history.

Kept apart from the `decks` collection so a hidden list can never ride along with a
deck through an existing route.
"""
from datetime import datetime
from typing import Any, Literal, Optional

from beanie import Document
from pydantic import BaseModel, Field
from pymongo import IndexModel

DecklistSource = Literal["moxfield", "manabox", "archidekt"]
Visibility = Literal["shown", "hidden"]


class DeckCard(BaseModel):
    """One card line in a decklist, in a shape that suits analytics later."""
    name: str
    name_key: str  # normalised name: accents folded, lower case, single spaces, " // " between faces
    quantity: int
    board: str  # commander, mainboard, sideboard, maybeboard, companion, signature_spell, ...
    scryfall_id: Optional[str] = None  # the printing
    oracle_id: Optional[str] = None  # the card, across printings
    set_code: Optional[str] = None
    collector_number: Optional[str] = None
    foil: bool = False
    type_line: Optional[str] = None
    mana_value: Optional[float] = None
    color_identity: list[str] = Field(default_factory=list)
    mana_cost: Optional[str] = None  # "{2}{U}{U}"; both faces for MDFCs: "{1}{G} // {3}{G}{G}"
    colors: list[str] = Field(default_factory=list)
    produced_mana: list[str] = Field(default_factory=list)  # W U B R G C
    game_changer: bool = False
    keywords: list[str] = Field(default_factory=list)
    oracle_text: Optional[str] = None  # both faces joined with "\n//\n"
    layout: Optional[str] = None


class CardChange(BaseModel):
    name: str
    board: str
    quantity: int


class DeckList(Document):
    deck_id: str
    player_id: str  # deck owner
    source: DecklistSource
    url: str
    source_deck_id: str
    source_name: Optional[str] = None
    visibility: Visibility = "shown"
    source_bracket: Optional[int] = None  # the bracket the owner set on the source (Moxfield, Archidekt)
    source_auto_bracket: Optional[int] = None  # the source's own computed bracket (Moxfield)
    bracket: Optional[dict[str, Any]] = None  # our estimate, for `bracket_version`
    bracket_version: Optional[int] = None
    combo_odds: Optional[float] = None  # chance of a combo online by turn 6 (services/power/combo_odds.py)
    combo_odds_key: Optional[str] = None  # combo_odds.odds_key() it was worked out under
    cards: list[DeckCard] = Field(default_factory=list)
    version: int = 1
    linked_at: datetime = Field(default_factory=datetime.utcnow)
    last_checked_at: datetime = Field(default_factory=datetime.utcnow)
    last_changed_at: datetime = Field(default_factory=datetime.utcnow)
    next_check_at: datetime = Field(default_factory=datetime.utcnow)
    last_error: Optional[str] = None
    last_error_at: Optional[datetime] = None

    class Settings:
        name = "deck_lists"
        indexes = [
            IndexModel([("deck_id", 1)], unique=True),
            [("player_id", 1)],
            [("next_check_at", 1)],
        ]


class DeckListVersion(Document):
    deck_id: str
    number: int
    created_at: datetime = Field(default_factory=datetime.utcnow)
    source: DecklistSource
    url: str
    cards: list[DeckCard] = Field(default_factory=list)
    added: list[CardChange] = Field(default_factory=list)
    removed: list[CardChange] = Field(default_factory=list)

    class Settings:
        name = "deck_list_versions"
        indexes = [
            IndexModel([("deck_id", 1), ("number", 1)], unique=True),
        ]

    def summary(self) -> dict[str, Any]:
        return {
            "number": self.number,
            "created_at": self.created_at,
            "source": self.source,
            "url": self.url,
            "card_count": sum(c.quantity for c in self.cards if c.board != "maybeboard"),
            "added": [c.model_dump() for c in self.added],
            "removed": [c.model_dump() for c in self.removed],
        }
