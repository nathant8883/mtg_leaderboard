"""Devices a player gets push notifications on: Expo tokens (Android/iOS app) and web push subscriptions (PWA)."""
from datetime import datetime
from typing import Literal

from beanie import Document
from pydantic import Field
from pymongo import IndexModel


class PushTarget(Document):
    player_id: str
    kind: Literal["expo", "web"]
    token: str  # Expo push token, or the web push subscription as JSON
    created_at: datetime = Field(default_factory=datetime.utcnow)

    class Settings:
        name = "push_targets"
        indexes = [IndexModel([("player_id", 1)]), IndexModel([("token", 1)], unique=True)]
