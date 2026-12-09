"""Outside card data behind deck power: card roles (Scryfall oracle tags), card salt and commander
synergy (EDHREC)."""
from datetime import datetime
from typing import Optional

from beanie import Document
from pydantic import BaseModel, Field
from pymongo import IndexModel


class CardRoles(Document):
    oracle_id: str
    roles: list[str]  # tutor, ramp, interaction, free_interaction, draw_engine

    class Settings:
        name = "card_roles"
        indexes = [IndexModel([("oracle_id", 1)], unique=True)]


class CardSalt(Document):
    name_key: str  # normalize_card_name of EDHREC's name
    salt: float
    front_key: Optional[str] = None  # a double-faced card's front face, so "Delver of Secrets" finds it

    class Settings:
        name = "card_salt"
        indexes = [IndexModel([("name_key", 1)], unique=True), [("front_key", 1)]]


class SynergyCard(BaseModel):
    name_key: str  # normalize_card_name of EDHREC's name
    synergy: float  # EDHREC's synergy as a fraction: 0.25 is +25%
    front_key: Optional[str] = None  # a double-faced card's front face


class CommanderSynergy(Document):
    """One commander's (or pair's) EDHREC page: the synergy of every card it lists."""
    slug: str  # the slug asked for: commander_slug() of the deck's commander names
    found: bool  # False when EDHREC has no page for it
    cards: list[SynergyCard] = Field(default_factory=list)
    fetched_at: datetime

    class Settings:
        name = "commander_synergy"
        indexes = [IndexModel([("slug", 1)], unique=True)]


class DataRefresh(Document):
    key: str  # "card_roles" or "card_salt"
    refreshed_at: datetime

    class Settings:
        name = "data_refresh"
        indexes = [IndexModel([("key", 1)], unique=True)]
