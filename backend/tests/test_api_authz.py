"""Authorization tests for endpoints that modify shared data.

Needs a throwaway MongoDB (default mongodb://127.0.0.1:27099):
    docker run -d --rm --name mtg-test-mongo -p 127.0.0.1:27099:27017 mongo:4.4
Skipped when it isn't reachable.
"""
import os

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from pymongo import AsyncMongoClient

from app.config import settings
from app.database import init_db
from app.main import app
from app.models.event import Event, PodAssignment, Round
from app.models.match import Match, MatchPlayer
from app.models.player import Player
from app.models.pod import Pod
from app.utils.jwt import create_access_token

TEST_MONGODB_URL = os.environ.get("TEST_MONGODB_URL", "mongodb://127.0.0.1:27099")
TEST_DATABASE = "mtg_leaderboard_test"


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


async def make_pod_match(admin: Player, member: Player) -> Match:
    pod = Pod(
        name="Test Pod",
        creator_id=str(admin.id),
        admin_ids=[str(admin.id)],
        member_ids=[str(admin.id), str(member.id)],
    )
    await pod.insert()
    match = Match(
        players=[
            MatchPlayer(player_id=str(admin.id), player_name=admin.name, deck_id="d1", deck_name="Deck 1", is_winner=True),
            MatchPlayer(player_id=str(member.id), player_name=member.name, deck_id="d2", deck_name="Deck 2"),
        ],
        winner_player_id=str(admin.id),
        winner_deck_id="d1",
        pod_id=str(pod.id),
    )
    await match.insert()
    return match


@pytest.mark.asyncio
async def test_delete_match_requires_auth(client):
    admin, member = await make_player("Alice"), await make_player("Bob")
    match = await make_pod_match(admin, member)

    resp = await client.delete(f"/api/matches/{match.id}")
    assert resp.status_code == 401
    assert await Match.get(match.id) is not None


@pytest.mark.asyncio
async def test_delete_match_rejects_non_admin_member(client):
    admin, member = await make_player("Alice"), await make_player("Bob")
    match = await make_pod_match(admin, member)

    resp = await client.delete(f"/api/matches/{match.id}", headers=auth(member))
    assert resp.status_code == 403
    assert await Match.get(match.id) is not None


@pytest.mark.asyncio
async def test_delete_match_allows_pod_admin(client):
    admin, member = await make_player("Alice"), await make_player("Bob")
    match = await make_pod_match(admin, member)

    resp = await client.delete(f"/api/matches/{match.id}", headers=auth(admin))
    assert resp.status_code == 204
    assert await Match.get(match.id) is None


@pytest.mark.asyncio
async def test_update_match_rejects_non_admin_and_allows_superuser(client):
    admin, member = await make_player("Alice"), await make_player("Bob")
    superuser = await make_player("Root", is_superuser=True)
    match = await make_pod_match(admin, member)

    resp = await client.put(f"/api/matches/{match.id}", json={"duration_seconds": 60}, headers=auth(member))
    assert resp.status_code == 403

    resp = await client.put(f"/api/matches/{match.id}", json={"duration_seconds": 60}, headers=auth(superuser))
    assert resp.status_code == 200
    assert (await Match.get(match.id)).duration_seconds == 60


@pytest.mark.asyncio
async def test_create_player_is_superuser_only_and_ignores_privileged_fields(client):
    regular = await make_player("Alice")
    superuser = await make_player("Root", is_superuser=True)
    body = {"name": "Mallory", "avatar": "M", "is_superuser": True}

    assert (await client.post("/api/players/", json=body)).status_code == 401
    assert (await client.post("/api/players/", json=body, headers=auth(regular))).status_code == 403

    resp = await client.post("/api/players/", json=body, headers=auth(superuser))
    assert resp.status_code == 201
    created = await Player.get(resp.json()["id"])
    assert created.name == "Mallory"
    assert created.is_superuser is False


@pytest.mark.asyncio
async def test_delete_player_is_superuser_only(client):
    victim = await make_player("Alice")
    regular = await make_player("Bob")
    superuser = await make_player("Root", is_superuser=True)

    assert (await client.delete(f"/api/players/{victim.id}")).status_code == 401
    assert (await client.delete(f"/api/players/{victim.id}", headers=auth(regular))).status_code == 403
    assert await Player.get(victim.id) is not None

    assert (await client.delete(f"/api/players/{victim.id}", headers=auth(superuser))).status_code == 204
    assert await Player.get(victim.id) is None


@pytest.mark.asyncio
async def test_event_game_state_requires_pod_seat(client):
    creator, seated, outsider = await make_player("Alice"), await make_player("Bob"), await make_player("Eve")
    event = Event(
        name="Test Event",
        pod_id="pod",
        creator_id=str(creator.id),
        player_count=4,
        round_count=1,
        status="active",
        current_round=1,
        rounds=[Round(round_number=1, pods=[PodAssignment(pod_index=0, player_ids=[str(seated.id)])])],
    )
    await event.insert()
    url = f"/api/events/{event.id}/rounds/1/pods/0/game-state"
    body = {"elapsed_seconds": 30, "player_states": {str(seated.id): {"life": 35}}}

    assert (await client.put(url, json=body)).status_code == 401
    assert (await client.put(url, json=body, headers=auth(outsider))).status_code == 403

    resp = await client.put(url, json=body, headers=auth(seated))
    assert resp.status_code == 200
    saved = await Event.get(event.id)
    assert saved.rounds[0].pods[0].live_game_state.player_states[str(seated.id)].life == 35

    assert (await client.put(url, json=body, headers=auth(creator))).status_code == 200
