from datetime import datetime
from typing import Optional

import pymongo
from beanie import Document
from pydantic import Field
from pymongo import IndexModel


class RefreshToken(Document):
    """Opaque refresh token (stored hashed), rotated on every use.

    Tokens descended from one login share a family_id. Presenting an
    already-rotated token means it leaked, so the whole family is revoked.
    """
    player_id: str
    token_hash: str
    family_id: str
    client: Optional[str] = None  # "web" | "ios" | "android"
    expires_at: datetime
    revoked_at: Optional[datetime] = None
    replaced_by_hash: Optional[str] = None
    created_at: datetime = Field(default_factory=datetime.utcnow)

    class Settings:
        name = "refresh_tokens"
        indexes = [
            IndexModel([("token_hash", pymongo.ASCENDING)], unique=True),
            IndexModel([("family_id", pymongo.ASCENDING)]),
            IndexModel([("player_id", pymongo.ASCENDING)]),
            IndexModel([("expires_at", pymongo.ASCENDING)], expireAfterSeconds=0),
        ]


class AuthCode(Document):
    """Single-use code handed to the web app after the OAuth redirect,
    exchanged for a token pair so tokens never appear in URLs."""
    code_hash: str
    player_id: str
    expires_at: datetime

    class Settings:
        name = "auth_codes"
        indexes = [
            IndexModel([("code_hash", pymongo.ASCENDING)], unique=True),
            IndexModel([("expires_at", pymongo.ASCENDING)], expireAfterSeconds=0),
        ]
