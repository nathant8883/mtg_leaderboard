"""Pod Pal Plus: a per-pod tier only a superuser switches, read in every pod response, and the gate
for Plus-only endpoints (see conftest for DB setup)"""
from datetime import datetime

import pytest
from fastapi import HTTPException

from app.models.player import Player
from app.models.pod import Pod
from app.routers.game_nights import require_plus
from tests.conftest import auth, make_player

pytestmark = pytest.mark.asyncio


async def make_pod(admin: Player, *members: Player, plus: bool = False) -> Pod:
    ids = [str(p.id) for p in (admin, *members)]
    pod = Pod(name="Friday Night", creator_id=ids[0], admin_ids=[ids[0]], member_ids=ids, plus=plus)
    await pod.insert()
    for p in (admin, *members):
        await p.set({Player.pod_ids: p.pod_ids + [str(pod.id)], Player.current_pod_id: str(pod.id)})
    return pod


async def stored_plus(pod: Pod) -> bool:
    return (await Pod.get(pod.id)).plus


# --- off unless switched on ----------------------------------------------------

async def test_new_pod_is_not_plus(client):
    alice = await make_player("Alice")

    r = await client.post("/api/pods/", params={"name": "Friday Night"}, headers=auth(alice))
    assert r.status_code == 201, r.text
    assert r.json()["plus"] is False
    assert (await Pod.get(r.json()["id"])).plus is False


async def test_pod_stored_before_plus_reads_as_not_plus(client):
    alice = await make_player("Alice")
    # Stored the way pods were before the field existed
    stored = await Pod.get_pymongo_collection().insert_one({
        "name": "Old Pod", "creator_id": str(alice.id), "admin_ids": [str(alice.id)],
        "member_ids": [str(alice.id)], "created_at": datetime(2025, 1, 1),
    })
    await alice.set({Player.pod_ids: [str(stored.inserted_id)]})

    assert (await Pod.get(stored.inserted_id)).plus is False
    r = await client.get(f"/api/pods/{stored.inserted_id}", headers=auth(alice))
    assert r.status_code == 200, r.text
    assert r.json()["plus"] is False


# --- a superuser switches it ---------------------------------------------------

async def test_superuser_turns_plus_on_and_off(client):
    alice = await make_player("Alice")
    root = await make_player("Root", is_superuser=True)
    pod = await make_pod(alice)

    r = await client.put(f"/api/pods/{pod.id}", json={"plus": True}, headers=auth(root))
    assert r.status_code == 200, r.text
    assert r.json()["plus"] is True
    assert await stored_plus(pod) is True

    r = await client.put(f"/api/pods/{pod.id}", json={"plus": False}, headers=auth(root))
    assert r.status_code == 200, r.text
    assert r.json()["plus"] is False
    assert await stored_plus(pod) is False


async def test_other_fields_leave_plus_alone(client):
    alice = await make_player("Alice")
    pod = await make_pod(alice, plus=True)

    r = await client.put(f"/api/pods/{pod.id}", json={"name": "Saturday Night"}, headers=auth(alice))
    assert r.status_code == 200, r.text
    assert r.json()["plus"] is True
    stored = await Pod.get(pod.id)
    assert (stored.name, stored.plus) == ("Saturday Night", True)


# --- a pod admin can't ---------------------------------------------------------

async def test_pod_admin_cannot_turn_plus_on(client):
    alice = await make_player("Alice")
    pod = await make_pod(alice)

    r = await client.put(f"/api/pods/{pod.id}", json={"plus": True}, headers=auth(alice))
    assert r.status_code == 403, r.text
    assert await stored_plus(pod) is False


async def test_pod_admin_cannot_turn_plus_off(client):
    alice = await make_player("Alice")
    pod = await make_pod(alice, plus=True)

    r = await client.put(f"/api/pods/{pod.id}", json={"plus": False}, headers=auth(alice))
    assert r.status_code == 403, r.text
    assert await stored_plus(pod) is True


async def test_pod_admin_cannot_slip_plus_in_with_a_rename(client):
    alice = await make_player("Alice")
    pod = await make_pod(alice)

    r = await client.put(f"/api/pods/{pod.id}", json={"name": "Plus Pod", "plus": True}, headers=auth(alice))
    assert r.status_code == 403, r.text
    stored = await Pod.get(pod.id)
    assert (stored.name, stored.plus) == ("Friday Night", False)


async def test_plus_as_a_query_parameter_is_ignored(client):
    alice = await make_player("Alice")
    pod = await make_pod(alice)

    r = await client.put(f"/api/pods/{pod.id}", params={"name": "Renamed", "plus": "true"}, headers=auth(alice))
    assert r.status_code == 200, r.text
    assert r.json()["plus"] is False
    assert await stored_plus(pod) is False


async def test_member_cannot_turn_plus_on(client):
    alice = await make_player("Alice")
    bob = await make_player("Bob")
    pod = await make_pod(alice, bob)

    r = await client.put(f"/api/pods/{pod.id}", json={"plus": True}, headers=auth(bob))
    assert r.status_code == 403, r.text
    assert await stored_plus(pod) is False


# --- read in every pod response ------------------------------------------------

@pytest.mark.parametrize("plus", [False, True])
async def test_plus_in_pod_responses(client, plus):
    alice = await make_player("Alice")
    bob = await make_player("Bob")
    pod = await make_pod(alice, bob, plus=plus)

    # The pod list (where both apps find the current pod)
    r = await client.get("/api/pods/", headers=auth(bob))
    assert r.status_code == 200, r.text
    assert [(p["id"], p["plus"]) for p in r.json()] == [(str(pod.id), plus)]

    # The pod
    r = await client.get(f"/api/pods/{pod.id}", headers=auth(bob))
    assert r.status_code == 200, r.text
    assert r.json()["plus"] is plus

    # The admin screens' pods
    r = await client.get("/api/admin/pods", headers=auth(alice))
    assert r.status_code == 200, r.text
    assert [(p["id"], p["plus"]) for p in r.json()] == [(str(pod.id), plus)]

    # After an update
    r = await client.put(f"/api/pods/{pod.id}", json={"description": "Fridays"}, headers=auth(alice))
    assert r.status_code == 200, r.text
    assert r.json()["plus"] is plus


# --- the gate ------------------------------------------------------------------

async def test_require_plus_lets_a_plus_pod_through(client):
    alice = await make_player("Alice")
    pod = await make_pod(alice, plus=True)

    assert require_plus(pod) is pod


async def test_require_plus_turns_other_pods_away(client):
    alice = await make_player("Alice")
    pod = await make_pod(alice)

    with pytest.raises(HTTPException) as refused:
        require_plus(pod)
    assert refused.value.status_code == 403
    assert refused.value.detail == "Pod Pal Plus required"
