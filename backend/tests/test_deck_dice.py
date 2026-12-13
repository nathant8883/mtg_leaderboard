"""A deck's own die: rolled whenever the deck is played, borrowed or not. Giving a deck its own die is a
Pod Pal Plus pick (its owner in a Plus pod); one already set is kept, and going back to the player's die
is always open (see conftest for DB setup)"""
import pytest

from app.models.player import Deck, Player
from app.models.pod import Pod
from tests.conftest import auth, make_player

pytestmark = pytest.mark.asyncio


async def make_pod(*members: Player, plus: bool = False) -> Pod:
    ids = [str(p.id) for p in members]
    pod = Pod(name="Friday Night", creator_id=ids[0], admin_ids=[ids[0]], member_ids=ids, plus=plus)
    await pod.insert()
    for p in members:
        await p.set({Player.pod_ids: p.pod_ids + [str(pod.id)], Player.current_pod_id: str(pod.id)})
    return pod


async def make_deck(owner: Player, name: str = "Yuriko") -> Deck:
    deck = Deck(name=name, player_id=str(owner.id), commander="Yuriko, the Tiger's Shadow", colors=["U", "B"])
    await deck.insert()
    await owner.set({Player.deck_ids: owner.deck_ids + [str(deck.id)]})
    return deck


def url(deck: Deck) -> str:
    return f"/api/decks/{deck.id}/dice"


async def test_a_deck_rolls_its_players_die_until_given_one(client):
    alice = await make_player("Alice")
    await make_pod(alice, plus=True)
    deck = await make_deck(alice)

    listed = (await client.get("/api/decks/", headers=auth(alice))).json()
    assert [d["dice"] for d in listed] == [None]

    r = await client.put(url(deck), json={"dice": "bone"}, headers=auth(alice))
    assert r.status_code == 200, r.text
    assert r.json()["dice"] == "bone"
    assert (await Deck.get(deck.id)).dice == "bone"
    assert (await client.get(f"/api/decks/{deck.id}", headers=auth(alice))).json()["dice"] == "bone"
    assert [d["dice"] for d in (await client.get("/api/decks/", headers=auth(alice))).json()] == ["bone"]


@pytest.mark.parametrize("die", ["standard", "molten"])
async def test_without_plus_a_deck_cannot_have_its_own_die(client, die):
    alice = await make_player("Alice")
    await make_pod(alice)
    deck = await make_deck(alice)

    r = await client.put(url(deck), json={"dice": die}, headers=auth(alice))
    assert r.status_code == 403, r.text
    assert (await Deck.get(deck.id)).dice is None


async def test_a_deck_keeps_its_die_and_can_always_go_back_to_the_players(client):
    alice = await make_player("Alice")
    await make_pod(alice)
    deck = await make_deck(alice)
    await deck.set({Deck.dice: "molten"})

    # Kept without Plus: sending the same die again is fine
    assert (await client.put(url(deck), json={"dice": "molten"}, headers=auth(alice))).status_code == 200
    r = await client.put(url(deck), json={"dice": None}, headers=auth(alice))
    assert r.status_code == 200, r.text
    assert (await Deck.get(deck.id)).dice is None


async def test_only_the_decks_owner_sets_its_die(client):
    alice, bob = await make_player("Alice"), await make_player("Bob")
    await make_pod(alice, bob, plus=True)
    deck = await make_deck(alice)

    r = await client.put(url(deck), json={"dice": "bone"}, headers=auth(bob))
    assert r.status_code == 403, r.text


async def test_an_unknown_die_is_refused(client):
    alice = await make_player("Alice")
    await make_pod(alice, plus=True)
    deck = await make_deck(alice)

    r = await client.put(url(deck), json={"dice": "d6-of-doom"}, headers=auth(alice))
    assert r.status_code == 422, r.text
