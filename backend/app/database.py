from pymongo import AsyncMongoClient
from beanie import init_beanie

from app.config import settings
from app.models.player import Player, Deck
from app.models.match import Match
from app.models.pod import Pod, PodInvite
from app.models.analytics import PlayerEloRating, EloHistoryEntry
from app.models.event import Event
from app.models.season import SeasonAward, SeasonFinalization
from app.models.auth_token import RefreshToken, AuthCode
from app.models.decklist import DeckList, DeckListVersion
from app.models.game_night import GameNight
from app.models.power_data import CardRoles, CardSalt, CommanderSynergy, DataRefresh
from app.models.push import PushTarget


DOCUMENT_MODELS = [Player, Deck, Match, Pod, PodInvite, PlayerEloRating, EloHistoryEntry, Event,
                   SeasonAward, SeasonFinalization, RefreshToken, AuthCode,
                   DeckList, DeckListVersion, GameNight, PushTarget, CardRoles, CardSalt, CommanderSynergy,
                   DataRefresh]


async def init_db():
    """Initialize database connection and Beanie ODM"""
    client = AsyncMongoClient(settings.mongodb_url)
    database = client[settings.database_name]

    # Initialize Beanie with all document models
    await init_beanie(
        database=database,
        document_models=DOCUMENT_MODELS
    )

    print(f"Connected to MongoDB: {settings.database_name}")


async def close_db():
    """Close database connection"""
    pass
