"""Dice: the die each player rolls for first player. Calm dice are everyone's; the rest (loud, tribes,
colour pairs) need a pod on Pod Pal Plus, and a die once picked is kept (see conftest for DB setup)"""
import pytest

from app.models.player import Player
from app.models.pod import Pod
from app.services.dice import CALM_DICE, DICE as ALL_DICE, PLUS_DICE
from tests.conftest import auth, make_player

pytestmark = pytest.mark.asyncio
DICE = "/api/auth/dice"


async def make_pod(*members: Player, plus: bool = False) -> Pod:
    ids = [str(p.id) for p in members]
    pod = Pod(name="Friday Night", creator_id=ids[0], admin_ids=[ids[0]], member_ids=ids, plus=plus)
    await pod.insert()
    for p in members:
        await p.set({Player.pod_ids: p.pod_ids + [str(pod.id)], Player.current_pod_id: str(pod.id)})
    return pod


async def test_a_new_player_rolls_standard_and_has_no_plus(client):
    alice = await make_player("Alice")
    await make_pod(alice)

    r = await client.get("/api/auth/me", headers=auth(alice))
    assert r.status_code == 200, r.text
    assert r.json()["dice"] is None
    assert r.json()["has_plus"] is False


@pytest.mark.parametrize("die", CALM_DICE)
async def test_anyone_picks_a_calm_die(client, die):
    alice = await make_player("Alice")
    await make_pod(alice)

    r = await client.put(DICE, json={"dice": die}, headers=auth(alice))
    assert r.status_code == 200, r.text
    assert r.json() == {"dice": die}
    assert (await Player.get(alice.id)).dice == die


async def test_the_pod_sees_each_players_die(client):
    alice, bob = await make_player("Alice"), await make_player("Bob")
    await make_pod(alice, bob)
    await client.put(DICE, json={"dice": "brass"}, headers=auth(bob))

    r = await client.get("/api/players/", headers=auth(alice))
    assert r.status_code == 200, r.text
    assert {p["name"]: p["dice"] for p in r.json()} == {"Alice": None, "Bob": "brass"}
    assert (await client.get("/api/auth/me", headers=auth(bob))).json()["dice"] == "brass"


def test_the_server_has_every_die_core_has():
    assert len(ALL_DICE) == len(set(ALL_DICE)) == 34
    assert set(PLUS_DICE) == set(ALL_DICE) - set(CALM_DICE)
    assert {"angel", "dinosaur", "pair-wu", "pair-gu"} <= set(PLUS_DICE)


@pytest.mark.parametrize("die", PLUS_DICE)
async def test_any_die_but_the_calm_ones_needs_plus(client, die):
    alice = await make_player("Alice")
    await make_pod(alice)

    r = await client.put(DICE, json={"dice": die}, headers=auth(alice))
    assert r.status_code == 403, r.text
    assert (await Player.get(alice.id)).dice is None


async def test_any_of_the_players_pods_on_plus_unlocks_the_loud_dice(client):
    alice, bob = await make_player("Alice"), await make_player("Bob")
    await make_pod(alice)
    await make_pod(bob, alice, plus=True)
    # Alice's current pod is the Plus one now; put her back in the other
    await make_pod(alice)

    assert (await client.get("/api/auth/me", headers=auth(alice))).json()["has_plus"] is True
    r = await client.put(DICE, json={"dice": "molten"}, headers=auth(alice))
    assert r.status_code == 200, r.text
    assert (await Player.get(alice.id)).dice == "molten"


async def test_a_pod_the_player_has_left_does_not_count(client):
    alice, bob = await make_player("Alice"), await make_player("Bob")
    pod = await make_pod(bob, alice, plus=True)
    await pod.set({Pod.member_ids: [str(bob.id)]})

    assert (await client.get("/api/auth/me", headers=auth(alice))).json()["has_plus"] is False
    assert (await client.put(DICE, json={"dice": "void"}, headers=auth(alice))).status_code == 403


async def test_a_superuser_picks_any_die(client):
    root = await make_player("Root", is_superuser=True)

    assert (await client.get("/api/auth/me", headers=auth(root))).json()["has_plus"] is True
    assert (await client.put(DICE, json={"dice": "gremlin"}, headers=auth(root))).status_code == 200


async def test_a_loud_die_is_kept_when_plus_goes(client):
    alice = await make_player("Alice")
    pod = await make_pod(alice, plus=True)
    assert (await client.put(DICE, json={"dice": "storm"}, headers=auth(alice))).status_code == 200
    await pod.set({Pod.plus: False})

    r = await client.get("/api/auth/me", headers=auth(alice))
    assert r.json()["dice"] == "storm" and r.json()["has_plus"] is False
    # Picking it again is fine; picking another loud one is not
    assert (await client.put(DICE, json={"dice": "storm"}, headers=auth(alice))).status_code == 200
    assert (await client.put(DICE, json={"dice": "prism"}, headers=auth(alice))).status_code == 403
    # And back to a calm one
    assert (await client.put(DICE, json={"dice": "bone"}, headers=auth(alice))).status_code == 200


@pytest.mark.parametrize("die", ["", "d20", "Standard", None])
async def test_an_unknown_die_is_refused(client, die):
    alice = await make_player("Alice")

    r = await client.put(DICE, json={"dice": die}, headers=auth(alice))
    assert r.status_code == 422, r.text


async def test_signed_out_cannot_pick(client):
    assert (await client.put(DICE, json={"dice": "bone"})).status_code in (401, 403)


@pytest.mark.parametrize("die", ["dragon", "pair-rw"])
async def test_a_tribe_or_pair_die_with_plus_is_kept_when_plus_goes(client, die):
    alice = await make_player("Alice")
    pod = await make_pod(alice, plus=True)
    assert (await client.put(DICE, json={"dice": die}, headers=auth(alice))).status_code == 200
    await pod.set({Pod.plus: False})

    assert (await client.get("/api/auth/me", headers=auth(alice))).json()["dice"] == die
    assert (await client.put(DICE, json={"dice": die}, headers=auth(alice))).status_code == 200
    assert (await client.put(DICE, json={"dice": "elf"}, headers=auth(alice))).status_code == 403
