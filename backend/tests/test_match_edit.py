"""Editing a game keeps what the edit doesn't change (needs a MongoDB).

Saving an edit that only changes the date used to wipe the knockout order, who
knocked out whom, the scoops and the alt win mark. Uses MTG_TEST_MONGO_URL
(default mongodb://localhost:27099) and a throwaway database; skipped if no
MongoDB is reachable.
"""
import asyncio
from datetime import date

import pytest

from app.models.match import Match
from app.models.player import Player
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
    plain = [{"player_id": p["player_id"], "deck_id": p["deck_id"]} for p in pairs]
    return match, None, plain, (ann, ben, cal, dee), (ann_decks, ben_decks, dee_decks)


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
    before = story(await update_match(match.id, UpdateMatchRequest()))

    # The live admin panel's save: seats, winner and date, nothing else
    after = await update_match(
        match.id,
        UpdateMatchRequest(
            player_deck_pairs=plain,
            winner_player_id=str(ann.id),
            winner_deck_id=plain[0]["deck_id"],
            match_date=date(2026, 11, 6),
        )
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
    again = await update_match(match.id, UpdateMatchRequest(match_date=date(2026, 11, 7)))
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
        )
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
        UpdateMatchRequest(player_deck_pairs=plain, winner_player_id=str(ben.id), winner_deck_id=plain[1]["deck_id"])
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
    )
    assert {name: s[0] for name, s in story(again).items()} == {"Dee": 1, "Ben": 3, "Ann": 2, "Cal": 4}
    assert story(again)["Dee"][1:3] == (None, None)


async def check_borrow_set_and_removed_seat():
    match, admin, plain, (ann, ben, cal, dee), (ann_decks, ben_decks, dee_decks) = await four_player_game()
    # Dee leaves the game; Ben now borrows Dee's deck
    seats = [plain[0], {"player_id": str(ben.id), "deck_id": str(dee_decks[0].id), "borrowed_from_player_id": str(dee.id)}, plain[2]]
    after = await update_match(
        match.id,
        UpdateMatchRequest(player_deck_pairs=seats, winner_player_id=str(ann.id), winner_deck_id=plain[0]["deck_id"])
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
    after = await update_match(
        match.id,
        UpdateMatchRequest(player_deck_pairs=pairs, winner_player_id=str(ben.id), winner_deck_id=f"draft-{ben.id}", match_date=date(2026, 11, 8))
    )
    ben_seat = next(p for p in after["players"] if p["player_id"] == str(ben.id))
    assert ben_seat["deck_name"] == "Draft Deck"
    assert ben_seat["is_winner"]


@pytest.mark.parametrize("check", [
    check_date_edit_keeps_story,
    check_whole_story_edit_replaces,
    check_winner_change_swaps_places,
    check_borrow_set_and_removed_seat,
    check_draft_deck_edit,
])
def test_match_edit(check):
    if not asyncio.run(run_with_test_db(check)):
        pytest.skip(f"MongoDB not reachable at {MONGO_URL}")
