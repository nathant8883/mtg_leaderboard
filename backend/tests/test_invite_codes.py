"""Pod invite codes: every pod has one, whoever may invite can read it, anyone signed in can join with it
(see conftest for DB setup)"""
import re
from datetime import datetime

import pytest
from beanie import PydanticObjectId
from pymongo.errors import DuplicateKeyError

from app.models.player import Player
from app.models.pod import Pod
from app.routers import pods as pods_router
from tests.conftest import auth, make_player

CODE = re.compile(r"^[A-Z]{3}-\d{3}$")
JOIN = "/api/pods/join"


async def make_pod(creator: Player, *members: Player, invite_code: str | None = None) -> Pod:
    ids = [str(p.id) for p in (creator, *members)]
    pod = Pod(name="Friday Night", creator_id=ids[0], admin_ids=[ids[0]], member_ids=ids, invite_code=invite_code)
    await pod.insert()
    for p in (creator, *members):
        await p.set({Player.pod_ids: p.pod_ids + [str(pod.id)]})
    return pod


def test_code_is_three_letters_a_hyphen_three_digits():
    assert all(CODE.match(pods_router.new_invite_code()) for _ in range(500))


# --- created with the pod, or on first read ------------------------------------

@pytest.mark.asyncio
async def test_new_pod_has_a_code(client):
    alice = await make_player("Alice")

    r = await client.post("/api/pods/", params={"name": "Friday Night"}, headers=auth(alice))
    assert r.status_code == 201, r.text
    pod = await Pod.get(r.json()["id"])
    assert CODE.match(pod.invite_code)

    r = await client.get(f"/api/pods/{pod.id}/invite-code", headers=auth(alice))
    assert r.status_code == 200, r.text
    assert r.json() == {"invite_code": pod.invite_code}


@pytest.mark.asyncio
async def test_pod_from_before_codes_gets_one_on_first_read(client):
    alice = await make_player("Alice")
    # Stored the way pods were before the field existed
    stored = await Pod.get_pymongo_collection().insert_one({
        "name": "Old Pod", "creator_id": str(alice.id), "admin_ids": [str(alice.id)],
        "member_ids": [str(alice.id)], "created_at": datetime(2025, 1, 1),
    })
    url = f"/api/pods/{stored.inserted_id}/invite-code"
    assert (await Pod.get(stored.inserted_id)).invite_code is None

    first = await client.get(url, headers=auth(alice))
    assert first.status_code == 200, first.text
    assert CODE.match(first.json()["invite_code"])
    assert (await Pod.get(stored.inserted_id)).invite_code == first.json()["invite_code"]

    again = await client.get(url, headers=auth(alice))
    assert again.json() == first.json()


@pytest.mark.asyncio
async def test_first_reads_at_the_same_time_get_the_same_code(client):
    alice = await make_player("Alice")
    pod = await make_pod(alice)

    # Two requests that both loaded the pod before either had given it a code
    loaded_by_one, loaded_by_other = await Pod.get(pod.id), await Pod.get(pod.id)
    one = await pods_router.ensure_invite_code(loaded_by_one)
    other = await pods_router.ensure_invite_code(loaded_by_other)

    assert CODE.match(one)
    assert other == one
    assert (await Pod.get(pod.id)).invite_code == one


@pytest.mark.asyncio
async def test_codes_are_unique_across_pods(client, monkeypatch):
    alice = await make_player("Alice")
    await make_pod(alice, invite_code="KTR-492")
    await make_pod(alice)
    await make_pod(alice)  # Pods without a code don't clash with each other

    with pytest.raises(DuplicateKeyError):
        await make_pod(alice, invite_code="KTR-492")

    # A draw that is already taken is drawn again
    draws = iter(["KTR-492", "KTR-492", "BXQ-107"])
    monkeypatch.setattr(pods_router, "new_invite_code", lambda: next(draws))
    r = await client.post("/api/pods/", params={"name": "Second"}, headers=auth(alice))
    assert r.status_code == 201, r.text
    assert (await Pod.get(r.json()["id"])).invite_code == "BXQ-107"


# --- who can read it -----------------------------------------------------------

@pytest.mark.asyncio
async def test_code_is_read_by_those_who_can_invite(client):
    admin, member, outsider = [await make_player(n) for n in ("Alice", "Bob", "Eve")]
    root = await make_player("Root", is_superuser=True)
    pod = await make_pod(admin, member)
    url = f"/api/pods/{pod.id}/invite-code"

    assert (await client.get(url)).status_code == 401
    assert (await client.get(url, headers=auth(member))).status_code == 403
    assert (await client.get(url, headers=auth(outsider))).status_code == 403
    assert (await Pod.get(pod.id)).invite_code is None

    as_admin = await client.get(url, headers=auth(admin))
    as_root = await client.get(url, headers=auth(root))
    assert as_admin.status_code == 200 and as_root.status_code == 200
    assert as_admin.json() == as_root.json()

    # The same people POST /pods/{pod_id}/invite lets through
    for who, allowed in [(admin, True), (root, True), (member, False), (outsider, False)]:
        invite = await client.post(f"/api/pods/{pod.id}/invite", headers=auth(who),
                                   params={"invitee_email": f"for-{who.name.lower()}@example.com"})
        assert (invite.status_code == 201) is allowed

    # A member made admin can read it too
    assert (await client.post(f"/api/pods/{pod.id}/members/{member.id}/promote", headers=auth(admin))).status_code == 200
    assert (await client.get(url, headers=auth(member))).json() == as_admin.json()

    missing = await client.get(f"/api/pods/{PydanticObjectId()}/invite-code", headers=auth(admin))
    assert missing.status_code == 404


# --- joining -------------------------------------------------------------------

@pytest.mark.asyncio
async def test_join_with_code(client):
    alice, bob = await make_player("Alice"), await make_player("Bob")
    pod = await make_pod(alice, invite_code="KTR-492")
    home = await make_pod(bob)
    await bob.set({Player.current_pod_id: str(home.id)})

    assert (await client.post(JOIN, json={"code": "KTR-492"})).status_code == 401

    r = await client.post(JOIN, json={"code": "KTR-492"}, headers=auth(bob))
    assert r.status_code == 200, r.text
    assert r.json() == {"message": "Joined pod successfully", "pod_id": str(pod.id), "pod_name": "Friday Night"}

    pod = await Pod.get(pod.id)
    assert pod.member_ids == [str(alice.id), str(bob.id)]
    assert pod.admin_ids == [str(alice.id)]
    bob = await Player.get(bob.id)
    assert bob.pod_ids == [str(home.id), str(pod.id)]
    assert bob.current_pod_id == str(home.id)

    # From here Bob is a member like any other
    listed = await client.get("/api/pods/", headers=auth(bob))
    assert {p["id"] for p in listed.json()} == {str(home.id), str(pod.id)}
    assert (await client.get(f"/api/pods/{pod.id}/members", headers=auth(bob))).status_code == 200
    switched = await client.post("/api/auth/switch-pod", params={"pod_id": str(pod.id)}, headers=auth(bob))
    assert switched.status_code == 200
    assert (await client.get(f"/api/pods/{pod.id}/invite-code", headers=auth(bob))).status_code == 403


@pytest.mark.asyncio
async def test_joining_leaves_a_player_where_accepting_an_invite_does(client):
    alice, invited, coded = [await make_player(n) for n in ("Alice", "Bob", "Cara")]
    pod = await make_pod(alice, invite_code="KTR-492")

    invite = await client.post(f"/api/pods/{pod.id}/invite", params={"invitee_player_id": str(invited.id)},
                               headers=auth(alice))
    accepted = await client.post(f"/api/pods/invites/{invite.json()['id']}/accept", headers=auth(invited))
    joined = await client.post(JOIN, json={"code": "KTR-492"}, headers=auth(coded))
    assert accepted.status_code == 200 and joined.status_code == 200
    assert {k: v for k, v in joined.json().items() if k != "message"} == \
        {k: v for k, v in accepted.json().items() if k != "message"}

    invited, coded = await Player.get(invited.id), await Player.get(coded.id)
    assert coded.pod_ids == invited.pod_ids == [str(pod.id)]
    assert coded.current_pod_id == invited.current_pod_id
    assert (await Pod.get(pod.id)).member_ids == [str(alice.id), str(invited.id), str(coded.id)]


@pytest.mark.asyncio
async def test_joining_twice_does_not_duplicate(client):
    alice, bob = await make_player("Alice"), await make_player("Bob")
    pod = await make_pod(alice, invite_code="KTR-492")

    for _ in range(2):
        r = await client.post(JOIN, json={"code": "KTR-492"}, headers=auth(bob))
        assert r.status_code == 200, r.text
        assert r.json()["pod_id"] == str(pod.id)
    # Someone already in the pod, here its creator
    assert (await client.post(JOIN, json={"code": "KTR-492"}, headers=auth(alice))).status_code == 200

    pod = await Pod.get(pod.id)
    assert pod.member_ids == [str(alice.id), str(bob.id)]
    assert pod.admin_ids == [str(alice.id)]
    assert (await Player.get(bob.id)).pod_ids == [str(pod.id)]
    assert (await Player.get(alice.id)).pod_ids == [str(pod.id)]


@pytest.mark.asyncio
@pytest.mark.parametrize("code", ["ZZZ-999", "KTR-49", "KTR-4921", "KTR", "nope", "-", ""])
async def test_unknown_code_is_404(client, code):
    alice, bob = await make_player("Alice"), await make_player("Bob")
    with_code = await make_pod(alice, invite_code="KTR-492")
    without_code = await make_pod(alice)

    r = await client.post(JOIN, json={"code": code}, headers=auth(bob))
    assert r.status_code == 404, r.text
    assert str(bob.id) not in (await Pod.get(with_code.id)).member_ids
    assert str(bob.id) not in (await Pod.get(without_code.id)).member_ids
    assert (await Player.get(bob.id)).pod_ids == []


@pytest.mark.asyncio
@pytest.mark.parametrize("typed", ["KTR-492", "ktr-492", "KTR492", "ktr492", "kTr-492", " ktr 492 "])
async def test_code_matches_in_any_case_with_or_without_the_hyphen(client, typed):
    alice, bob = await make_player("Alice"), await make_player("Bob")
    pod = await make_pod(alice, invite_code="KTR-492")
    await make_pod(alice, invite_code="KTR-493")

    r = await client.post(JOIN, json={"code": typed}, headers=auth(bob))
    assert r.status_code == 200, r.text
    assert r.json()["pod_id"] == str(pod.id)
    assert (await Pod.get(pod.id)).member_ids == [str(alice.id), str(bob.id)]
