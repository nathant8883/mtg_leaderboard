"""Outside card data behind deck power: card roles (Scryfall oracle tags) and card salt (EDHREC)."""
from datetime import datetime
from typing import Optional

from beanie import Document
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


class DataRefresh(Document):
    key: str  # "card_roles" or "card_salt"
    refreshed_at: datetime

    class Settings:
        name = "data_refresh"
        indexes = [IndexModel([("key", 1)], unique=True)]
