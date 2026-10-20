"""Shared fixtures for API tests.

API tests need a throwaway MongoDB (default mongodb://127.0.0.1:27099):
    docker run -d --rm --name mtg-test-mongo -p 127.0.0.1:27099:27017 mongo:4.4
They're skipped when it isn't reachable.
"""
import os

# Keep test traffic out of the real Logfire project (backend/.env carries the token)
os.environ["LOGFIRE_TOKEN"] = ""
# Response models reject undeclared fields under test (see app/schemas/base.py)
os.environ["STRICT_RESPONSE_MODELS"] = "1"

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from pymongo import AsyncMongoClient

from app.config import settings
from app.database import init_db
from app.main import app
from app.models.player import Player
from app.utils.jwt import create_access_token

TEST_MONGODB_URL = os.environ.get("TEST_MONGODB_URL", "mongodb://127.0.0.1:27099")
TEST_DATABASE = os.environ.get("TEST_DATABASE", "mtg_leaderboard_test")


@pytest_asyncio.fixture
async def client():
    mongo = AsyncMongoClient(TEST_MONGODB_URL, serverSelectionTimeoutMS=1000)
    try:
        await mongo.admin.command("ping")
    except Exception:
        pytest.skip(f"Test MongoDB not reachable at {TEST_MONGODB_URL}")
    await mongo.drop_database(TEST_DATABASE)

    settings.mongodb_url = TEST_MONGODB_URL
    settings.database_name = TEST_DATABASE
    await init_db()

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        yield c

    await mongo.drop_database(TEST_DATABASE)
    await mongo.close()


def auth(player: Player) -> dict:
    return {"Authorization": f"Bearer {create_access_token(str(player.id))}"}


async def make_player(name: str, is_superuser: bool = False) -> Player:
    player = Player(name=name, avatar=name[0], is_superuser=is_superuser)
    await player.insert()
    return player
