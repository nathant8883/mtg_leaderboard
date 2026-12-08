"""What the admin screens ask of the API (needs a MongoDB): games of a chosen pod,
retired decks in the deck list, and editing a player without losing what wasn't sent.

Uses MTG_TEST_MONGO_URL (default mongodb://localhost:27099) and a throwaway
database; skipped if no MongoDB is reachable.
"""
import asyncio
from datetime import date

import pytest
from fastapi import HTTPException

from app.models.match import Match
from app.models.player import Deck, Player
from app.models.pod import Pod
from app.routers.decks import CreateDeckRequest, get_all_decks, update_deck
from app.routers.matches import CreateMatchRequest, create_match, get_admin_totals, get_all_matches
from app.routers.players import update_player
from tests.test_borrowed_decks import MONGO_URL, make_player, run_with_test_db

# A 1x1 PNG
PNG = (
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk"
    "YPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="
)


async def two_pods():
    ann, ann_decks = await make_player("Ann", 2)
    ben, ben_decks = await make_player("Ben", 1)
    cal, cal_decks = await make_player("Cal", 1)
    home = await Pod(name="Home", creator_id=str(ann.id), member_ids=[str(p.id) for p in (ann, ben, cal)], admin_ids=[str(ann.id)]).insert()
    away = await Pod(name="Away", creator_id=str(ben.id), member_ids=[str(ben.id), str(cal.id)], admin_ids=[str(ben.id)]).insert()
    for pod in (home, away):
        for p in (ann, ben, cal):
            if str(p.id) in pod.member_ids:
                p.pod_ids.append(str(pod.id))
    for p in (ann, ben, cal):
        p.current_pod_id = str(home.id)
        await p.save()

    seat = {ann.id: ann_decks[0], ben.id: ben_decks[0], cal.id: cal_decks[0]}

    async def game(pod, players, winner):
        ben.current_pod_id = str(pod.id)
        await create_match(
            CreateMatchRequest(
                player_deck_pairs=[{"player_id": str(p.id), "deck_id": str(seat[p.id].id)} for p in players],
                winner_player_id=str(winner.id), winner_deck_id=str(seat[winner.id].id), match_date=date(2026, 11, 5),
            ),
            current_player=ben,
        )

    await game(home, (ann, ben, cal), ann)
    await game(home, (ann, ben, cal), ben)
    await game(away, (ben, cal), cal)
    ben.current_pod_id = str(home.id)
    return (ann, ben, cal), (home, away), (ann_decks, ben_decks, cal_decks)


async def check_games_of_a_pod():
    (ann, ben, cal), (home, away), _ = await two_pods()
    assert await Match.find(Match.pod_id == str(away.id)).count() == 1
    # Current pod by default
    assert len(await get_all_matches(current_player=ann)) == 2
    # A member asks for another of their pods
    away_games = await get_all_matches(pod_id=str(away.id), current_player=ben)
    assert [g["winner_player_id"] for g in away_games] == [str(cal.id)]
    # Not a member: nothing
    assert await get_all_matches(pod_id=str(away.id), current_player=ann) == []
    # A superuser sees any pod
    admin = await Player(name="Admin", is_superuser=True).insert()
    assert len(await get_all_matches(pod_id=str(away.id), current_player=admin)) == 1
    assert await get_all_matches(pod_id=str(away.id), current_player=None) == []


async def check_retired_decks():
    (ann, ben, cal), _, (ann_decks, _, _) = await two_pods()
    await ann_decks[1].set({Deck.disabled: True})
    active = {d["id"] for d in await get_all_decks(current_player=ann)}
    every = {d["id"]: d["disabled"] for d in await get_all_decks(include_retired=True, current_player=ann)}
    assert str(ann_decks[1].id) not in active
    assert every[str(ann_decks[1].id)] is True
    assert set(every) - active == {str(ann_decks[1].id)}


async def check_player_edit_keeps_what_was_not_sent():
    ann, ann_decks = await make_player("Ann", 1)
    await ann.set({Player.avatar: "A", Player.deck_ids: [str(ann_decks[0].id)], Player.custom_avatar: PNG})
    admin = await Player(name="Admin", is_superuser=True).insert()

    # A rename alone
    await update_player(ann.id, Player(name="Annie"), current_player=admin)
    saved = await Player.get(ann.id)
    assert (saved.name, saved.avatar, saved.deck_ids, saved.custom_avatar) == ("Annie", "A", [str(ann_decks[0].id)], PNG)

    # Removing the photo
    await update_player(ann.id, Player(name="Annie", custom_avatar=""), current_player=admin)
    assert (await Player.get(ann.id)).custom_avatar is None

    # Setting one
    await update_player(ann.id, Player(name="Annie", custom_avatar=PNG), current_player=admin)
    assert (await Player.get(ann.id)).custom_avatar == PNG

    # Not an image
    with pytest.raises(HTTPException) as err:
        await update_player(ann.id, Player(name="Annie", custom_avatar="not a picture"), current_player=admin)
    assert err.value.status_code == 422

    # Someone else's photo is not theirs to change
    ben = await Player(name="Ben").insert()
    with pytest.raises(HTTPException) as err:
        await update_player(ann.id, Player(name="Ann", custom_avatar=""), current_player=ben)
    assert err.value.status_code == 403


async def check_deck_owner_and_retired():
    ann, ann_decks = await make_player("Ann", 1)
    ben, _ = await make_player("Ben", 0)
    deck = ann_decks[0]
    await deck.set({Deck.disabled: True})
    await ann.set({Player.deck_ids: [str(deck.id)]})
    admin = await Player(name="Admin", is_superuser=True).insert()

    # A rename leaves it retired
    await update_deck(deck.id, CreateDeckRequest(name="Renamed", commander="X"), current_player=ann)
    saved = await Deck.get(deck.id)
    assert (saved.name, saved.disabled, saved.player_id) == ("Renamed", True, str(ann.id))

    # Ann can't give it away
    with pytest.raises(HTTPException) as err:
        await update_deck(deck.id, CreateDeckRequest(name="Renamed", commander="X", player_id=str(ben.id)), current_player=ann)
    assert err.value.status_code == 403

    # A superuser can, and brings it back
    await update_deck(deck.id, CreateDeckRequest(name="Renamed", commander="X", player_id=str(ben.id), disabled=False), current_player=admin)
    saved = await Deck.get(deck.id)
    assert (saved.player_id, saved.disabled) == (str(ben.id), False)
    assert (await Player.get(ann.id)).deck_ids == []

    with pytest.raises(HTTPException) as err:
        await update_deck(deck.id, CreateDeckRequest(name="Renamed", commander="X", player_id="nobody"), current_player=admin)
    assert err.value.status_code == 404


async def check_admin_totals():
    (ann, ben, cal), (home, away), (ann_decks, ben_decks, cal_decks) = await two_pods()
    # A Founder's Season game in Home, before Season 1
    old = await create_match(
        CreateMatchRequest(
            player_deck_pairs=[{"player_id": str(p.id), "deck_id": str(d[0].id)} for p, d in ((ann, ann_decks), (ben, ben_decks), (cal, cal_decks))],
            winner_player_id=str(cal.id), winner_deck_id=str(cal_decks[0].id), match_date=date(2026, 11, 6),
        ),
        current_player=ben,
    )
    await (await Match.get(old["id"])).set({Match.match_date: date(2025, 5, 1)})
    admin = await Player(name="Admin", is_superuser=True).insert()

    every = await get_admin_totals(current_player=admin)
    assert every["players"] == {str(ann.id): 3, str(ben.id): 4, str(cal.id): 4}
    assert every["decks"] == {
        str(ann_decks[0].id): {"games": 3, "wins": 1},
        str(ben_decks[0].id): {"games": 4, "wins": 1},
        str(cal_decks[0].id): {"games": 4, "wins": 2},
    }
    assert every["pods"] == {str(home.id): {"games": 3, "seasons": 2}, str(away.id): {"games": 1, "seasons": 1}}

    # Ann is only in Home: Away's game is not counted
    mine = await get_admin_totals(current_player=ann)
    assert mine["players"] == {str(ann.id): 3, str(ben.id): 3, str(cal.id): 3}
    assert set(mine["pods"]) == {str(home.id)}


@pytest.mark.parametrize("check", [check_games_of_a_pod, check_retired_decks, check_player_edit_keeps_what_was_not_sent, check_deck_owner_and_retired, check_admin_totals])
def test_admin_queries(check):
    if not asyncio.run(run_with_test_db(check)):
        pytest.skip(f"MongoDB not reachable at {MONGO_URL}")
