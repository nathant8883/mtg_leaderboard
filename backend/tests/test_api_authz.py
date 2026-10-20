"""Authorization tests for endpoints that modify shared data (see conftest for DB setup)"""
import pytest

from app.models.event import Event, PodAssignment, Round
from app.models.match import Match, MatchPlayer
from app.models.player import Player
from app.models.pod import Pod
from tests.conftest import auth, make_player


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


@pytest.mark.asyncio
async def test_v1_and_legacy_prefixes_serve_same_routes(client):
    alice = await make_player("Alice")
    assert (await client.get("/api/v1/auth/me", headers=auth(alice))).json()["id"] == str(alice.id)
    assert (await client.get("/api/auth/me", headers=auth(alice))).json()["id"] == str(alice.id)


@pytest.mark.asyncio
async def test_outdated_native_app_gets_426_but_can_read_app_config(client, monkeypatch):
    from app.config import settings
    monkeypatch.setattr(settings, "min_app_version", "1.2.0")
    alice = await make_player("Alice")
    old = {**auth(alice), "X-Platform": "ios", "X-App-Version": "1.1.9"}
    current = {**auth(alice), "X-Platform": "android", "X-App-Version": "1.2.0"}

    assert (await client.get("/api/v1/auth/me", headers=old)).status_code == 426
    assert (await client.get("/api/v1/auth/me", headers=current)).status_code == 200
    assert (await client.get("/api/v1/auth/me", headers={**auth(alice), "X-Platform": "web"})).status_code == 200
    config = await client.get("/api/v1/app-config", headers=old)
    assert config.status_code == 200
    assert config.json()["min_supported_version"] == "1.2.0"
