"""Editing a game keeps what the edit doesn't change (needs a MongoDB).

Saving an edit that only changes the date used to wipe the knockout order, who
knocked out whom, the scoops and the alt win mark. Uses MTG_TEST_MONGO_URL
(default mongodb://localhost:27099) and a throwaway database; skipped if no
MongoDB is reachable.
"""
import asyncio
from datetime import date

import pytest

from fastapi import HTTPException

from app.models.match import Match
from app.models.player import Player
from app.models.pod import Pod
from app.routers.matches import CreateMatchRequest, UpdateMatchRequest, create_match, update_match
from tests.test_borrowed_decks import MONGO_URL, make_player, run_with_test_db


async def four_player_game():
    """Ann wins by alt win; Ben killed Cal, Dee scooped, Ben was killed by Ann; Cal borrowed Ann's deck."""
    ann, ann_decks = await make_player("Ann", 2)
    ben, ben_decks = await make_player("Ben", 1)
    cal, _ = await make_player("Cal", 0)
    dee, dee_decks = await make_player("Dee", 1)
    pairs = [
        {"player_id": str(ann.id), "deck_id": str(ann_decks[0].id)},
        {"player_id": str(ben.id), "deck_id": str(ben_decks[0].id)},
        {"player_id": str(cal.id), "deck_id": str(ann_decks[1].id), "borrowed_from_player_id": str(ann.id)},
        {"player_id": str(dee.id), "deck_id": str(dee_decks[0].id)},
    ]
    await create_match(
        CreateMatchRequest(
            player_deck_pairs=pairs,
            winner_player_id=str(ann.id),
            winner_deck_id=str(ann_decks[0].id),
            match_date=date(2026, 11, 5),
            first_player_position=1,
            elimination_orders={str(ann.id): 1, str(ben.id): 2, str(dee.id): 3, str(cal.id): 4},
            elimination_details={
                str(ben.id): {"eliminated_by_player_id": str(ann.id), "elimination_type": "kill"},
                str(dee.id): {"elimination_type": "scoop"},
                str(cal.id): {"eliminated_by_player_id": str(ben.id), "elimination_type": "kill"},
            },
        ),
        current_player=None,
    )
    match = await Match.find_one()
    # Alt wins come from the live tracker's older path; set it as stored data
    match.players[0].is_alt_win = True
    await match.save()
    admin = await Player(name="Admin", is_superuser=True).insert()
    plain = [{"player_id": p["player_id"], "deck_id": p["deck_id"]} for p in pairs]
    return match, admin, plain, (ann, ben, cal, dee), (ann_decks, ben_decks, dee_decks)


def story(result):
    return {
        p["player_name"]: (
            p["elimination_order"], p["eliminated_by_player_id"], p["elimination_type"],
            p["is_alt_win"], p["borrowed_from_player_name"], p["is_winner"],
        )
        for p in result["players"]
    }


async def check_date_edit_keeps_story():
    match, admin, plain, (ann, ben, cal, dee), _ = await four_player_game()
    before = story(await update_match(match.id, UpdateMatchRequest(), current_player=admin))

    # The live admin panel's save: seats, winner and date, nothing else
    after = await update_match(
        match.id,
        UpdateMatchRequest(
            player_deck_pairs=plain,
            winner_player_id=str(ann.id),
            winner_deck_id=plain[0]["deck_id"],
            match_date=date(2026, 11, 6),
        ),
        current_player=admin,
    )
    assert after["match_date"] == "2026-11-06"
    assert story(after) == before
    assert story(after) == {
        "Ann": (1, None, None, True, None, True),
        "Ben": (2, str(ann.id), "kill", False, None, False),
        "Dee": (3, None, "scoop", False, None, False),
        "Cal": (4, str(ben.id), "kill", False, "Ann", False),
    }
    assert after["first_player_position"] == 1

    # A date-only edit with no seats keeps it too
    again = await update_match(match.id, UpdateMatchRequest(match_date=date(2026, 11, 7)), current_player=admin)
    assert story(again) == before


async def check_whole_story_edit_replaces():
    match, admin, plain, (ann, ben, cal, dee), _ = await four_player_game()
    seats = [dict(p) for p in plain]
    seats[2]["borrowed_from_player_id"] = None  # Cal's deck was his own after all... not Ann's
    seats[1]["is_alt_win"] = True
    after = await update_match(
        match.id,
        UpdateMatchRequest(
            player_deck_pairs=seats,
            winner_player_id=str(ben.id),
            winner_deck_id=seats[1]["deck_id"],
            elimination_orders={str(ben.id): 1, str(ann.id): 2, str(cal.id): 3, str(dee.id): 4},
            elimination_details={
                str(ann.id): {"eliminated_by_player_id": str(ben.id), "elimination_type": "kill"},
                str(cal.id): {"elimination_type": "scoop"},
                str(dee.id): {"eliminated_by_player_id": str(ann.id), "elimination_type": "kill"},
            },
        ),
        current_player=admin,
    )
    assert story(after) == {
        "Ben": (1, None, None, True, None, True),
        "Ann": (2, str(ben.id), "kill", False, None, False),
        "Cal": (3, None, "scoop", False, None, False),
        "Dee": (4, str(ann.id), "kill", False, None, False),
    }


async def check_winner_change_swaps_places():
    """Today's admin panel can change the winner; the old and new winner swap places."""
    match, admin, plain, (ann, ben, cal, dee), _ = await four_player_game()
    after = await update_match(
        match.id,
        UpdateMatchRequest(player_deck_pairs=plain, winner_player_id=str(ben.id), winner_deck_id=plain[1]["deck_id"]),
        current_player=admin,
    )
    assert story(after) == {
        "Ben": (1, None, None, False, None, True),
        "Ann": (2, None, None, False, None, False),
        "Dee": (3, None, "scoop", False, None, False),
        "Cal": (4, str(ben.id), "kill", False, "Ann", False),
    }

    # The same with no seats sent
    again = await update_match(
        match.id,
        UpdateMatchRequest(winner_player_id=str(dee.id), winner_deck_id=plain[3]["deck_id"]),
        current_player=admin,
    )
    assert {name: s[0] for name, s in story(again).items()} == {"Dee": 1, "Ben": 3, "Ann": 2, "Cal": 4}
    assert story(again)["Dee"][1:3] == (None, None)


async def check_borrow_set_and_removed_seat():
    match, admin, plain, (ann, ben, cal, dee), (ann_decks, ben_decks, dee_decks) = await four_player_game()
    # Dee leaves the game; Ben now borrows Dee's deck
    seats = [plain[0], {"player_id": str(ben.id), "deck_id": str(dee_decks[0].id), "borrowed_from_player_id": str(dee.id)}, plain[2]]
    after = await update_match(
        match.id,
        UpdateMatchRequest(player_deck_pairs=seats, winner_player_id=str(ann.id), winner_deck_id=plain[0]["deck_id"]),
        current_player=admin,
    )
    by_name = {p["player_name"]: p for p in after["players"]}
    assert set(by_name) == {"Ann", "Ben", "Cal"}
    assert by_name["Ben"]["borrowed_from_player_name"] == "Dee"
    assert by_name["Cal"]["borrowed_from_player_name"] == "Ann"
    assert by_name["Ben"]["eliminated_by_player_id"] == str(ann.id)


async def check_draft_deck_edit():
    ann, ann_decks = await make_player("Ann", 1)
    ben, _ = await make_player("Ben", 0)
    cal, cal_decks = await make_player("Cal", 1)
    pairs = [
        {"player_id": str(ann.id), "deck_id": str(ann_decks[0].id)},
        {"player_id": str(ben.id), "deck_id": f"draft-{ben.id}"},
        {"player_id": str(cal.id), "deck_id": str(cal_decks[0].id)},
    ]
    await create_match(
        CreateMatchRequest(player_deck_pairs=pairs, winner_player_id=str(ben.id), winner_deck_id=f"draft-{ben.id}", match_date=date(2026, 11, 5)),
        current_player=None,
    )
    match = await Match.find_one()
    admin = await Player(name="Admin", is_superuser=True).insert()
    after = await update_match(
        match.id,
        UpdateMatchRequest(player_deck_pairs=pairs, winner_player_id=str(ben.id), winner_deck_id=f"draft-{ben.id}", match_date=date(2026, 11, 8)),
        current_player=admin,
    )
    ben_seat = next(p for p in after["players"] if p["player_id"] == str(ben.id))
    assert ben_seat["deck_name"] == "Draft Deck"
    assert ben_seat["is_winner"]


async def check_new_game_alt_win():
    ann, ann_decks = await make_player("Ann", 1)
    ben, ben_decks = await make_player("Ben", 1)
    pairs = [
        {"player_id": str(ann.id), "deck_id": str(ann_decks[0].id), "is_alt_win": True},
        {"player_id": str(ben.id), "deck_id": str(ben_decks[0].id), "is_alt_win": True},
    ]
    result = await create_match(
        CreateMatchRequest(player_deck_pairs=pairs, winner_player_id=str(ann.id), winner_deck_id=str(ann_decks[0].id), match_date=date(2026, 11, 5)),
        current_player=None,
    )
    # Only the winner can have won by an alt win
    assert {p["player_name"]: p["is_alt_win"] for p in result["players"]} == {"Ann": True, "Ben": False}


async def check_move_to_another_pod():
    ann, ann_decks = await make_player("Ann", 1)
    ben, ben_decks = await make_player("Ben", 1)
    members = [str(ann.id), str(ben.id)]
    home = await Pod(name="Home", creator_id=str(ann.id), member_ids=members, admin_ids=[str(ann.id)]).insert()
    away = await Pod(name="Away", creator_id=str(ben.id), member_ids=members, admin_ids=[str(ben.id)]).insert()
    ann.current_pod_id = str(home.id)
    await create_match(
        CreateMatchRequest(
            player_deck_pairs=[{"player_id": str(ann.id), "deck_id": str(ann_decks[0].id)}, {"player_id": str(ben.id), "deck_id": str(ben_decks[0].id)}],
            winner_player_id=str(ann.id), winner_deck_id=str(ann_decks[0].id), match_date=date(2026, 11, 5),
        ),
        current_player=ann,
    )
    match = await Match.find_one()
    assert match.pod_id == str(home.id)

    # Ann runs Home but not Away
    with pytest.raises(HTTPException) as err:
        await update_match(match.id, UpdateMatchRequest(pod_id=str(away.id)), current_player=ann)
    assert err.value.status_code == 403
    assert (await Match.get(match.id)).pod_id == str(home.id)

    admin = await Player(name="Admin", is_superuser=True).insert()
    moved = await update_match(match.id, UpdateMatchRequest(pod_id=str(away.id)), current_player=admin)
    assert moved["pod_id"] == str(away.id)
    with pytest.raises(HTTPException) as err:
        await update_match(match.id, UpdateMatchRequest(pod_id="nope"), current_player=admin)
    assert err.value.status_code == 404


async def check_turn_times_saved_and_kept():
    """The live game's turn timers: each player's time and turns are saved, and an edit keeps them."""
    ann, ann_decks = await make_player("Ann", 1)
    ben, ben_decks = await make_player("Ben", 1)
    cal, cal_decks = await make_player("Cal", 1)
    pairs = [
        {"player_id": str(ann.id), "deck_id": str(ann_decks[0].id)},
        {"player_id": str(ben.id), "deck_id": str(ben_decks[0].id)},
        {"player_id": str(cal.id), "deck_id": str(cal_decks[0].id)},
    ]
    created = await create_match(
        CreateMatchRequest(
            player_deck_pairs=pairs,
            winner_player_id=str(ann.id),
            winner_deck_id=pairs[0]["deck_id"],
            match_date=date(2026, 12, 12),
            turn_times={str(ann.id): {"seconds": 940, "turns": 9}, str(ben.id): {"seconds": 1205, "turns": 9}},
        ),
        current_player=None,
    )
    times = lambda result: {p["player_name"]: (p["turn_seconds"], p["turns"]) for p in result["players"]}
    assert times(created) == {"Ann": (940, 9), "Ben": (1205, 9), "Cal": (None, None)}

    admin = await Player(name="Admin", is_superuser=True).insert()
    match = await Match.find_one()
    edited = await update_match(
        match.id,
        UpdateMatchRequest(player_deck_pairs=pairs, winner_player_id=str(ben.id), winner_deck_id=pairs[1]["deck_id"]),
        current_player=admin,
    )
    assert times(edited) == times(created)

    # A game without the timers has none
    plain = await create_match(
        CreateMatchRequest(player_deck_pairs=pairs, winner_player_id=str(ann.id), winner_deck_id=pairs[0]["deck_id"], match_date=date(2026, 12, 12)),
        current_player=None,
    )
    assert set(times(plain).values()) == {(None, None)}

    with pytest.raises(ValueError):
        CreateMatchRequest(player_deck_pairs=pairs, winner_player_id=str(ann.id), winner_deck_id=pairs[0]["deck_id"],
                           match_date=date(2026, 12, 12), turn_times={str(ann.id): {"seconds": -1, "turns": 1}})


@pytest.mark.parametrize("check", [
    check_new_game_alt_win,
    check_move_to_another_pod,
    check_date_edit_keeps_story,
    check_whole_story_edit_replaces,
    check_winner_change_swaps_places,
    check_borrow_set_and_removed_seat,
    check_draft_deck_edit,
    check_turn_times_saved_and_kept,
])
def test_match_edit(check):
    if not asyncio.run(run_with_test_db(check)):
        pytest.skip(f"MongoDB not reachable at {MONGO_URL}")
