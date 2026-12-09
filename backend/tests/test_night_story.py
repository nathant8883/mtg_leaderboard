"""The night's story: the winners' strip and MVP on every night, the decks' commanders and art and the
players' pictures in the wrap-up, old games without times or knockouts."""
from datetime import date, timedelta

import pytest

from app.models.match import Match, MatchPlayer
from app.models.player import Deck, Player
from app.models.game_night import utcnow
from tests.conftest import auth
from tests.night_helpers import create_night, make_table, save_game

pytestmark = pytest.mark.asyncio


async def test_strip_is_in_play_order_with_the_mvp(client):
    t = await make_table("Camden", "Aaron", "Mark")
    await t.decks[str(t[1].id)].set({Deck.commander_image_url: "https://img.example/aaron.jpg"})
    await t[2].set({Player.picture: "https://pics.example/mark.png"})
    start = utcnow() - timedelta(hours=3)
    night = await create_night(client, t[0], t.pod, start, hours=4)

    # Saved out of order: the game that started later is saved first
    later = await save_game(client, t, 2, start + timedelta(minutes=70), duration=1500)
    earlier = await save_game(client, t, 1, start + timedelta(minutes=5), duration=3600, kills={0: 1, 2: 1})
    third = await save_game(client, t, 1, start + timedelta(minutes=100), duration=1200)

    body = (await client.get(f"/api/game-nights/{night['id']}", headers=auth(t[0]))).json()
    assert [w["match_id"] for w in body["winners"]] == [earlier["id"], later["id"], third["id"]]
    assert body["winners"][0] == {
        "match_id": earlier["id"], "player_id": str(t[1].id), "player_name": "Aaron",
        "deck_name": "Aaron's deck", "commander_image_url": "https://img.example/aaron.jpg",
    }
    assert body["winners"][1]["commander_image_url"] is None  # Mark's deck has no art
    assert body["mvp"] == {"player_id": str(t[1].id), "player_name": "Aaron"}

    w = body["wrapup"]
    aaron_deck = next(d for d in w["decks"] if d["player_id"] == str(t[1].id))
    assert aaron_deck["commander"] == "Atraxa, Praetors' Voice"
    assert aaron_deck["commander_image_url"] == "https://img.example/aaron.jpg"
    assert (aaron_deck["games"], aaron_deck["wins"]) == (3, 2)
    pictures = {p["player_name"]: p["avatar"] for p in w["players"]}
    assert pictures == {"Aaron": None, "Mark": "https://pics.example/mark.png", "Camden": None}

    listed = (await client.get(f"/api/game-nights/pod/{t.pod.id}", headers=auth(t[0]))).json()
    assert listed[0]["winners"] == body["winners"] and listed[0]["mvp"] == body["mvp"]


async def test_nights_without_games_have_no_strip(client):
    t = await make_table("Camden", "Aaron", "Mark")
    night = await create_night(client, t[0], t.pod, utcnow() + timedelta(days=2))
    assert night["winners"] == [] and night["mvp"] is None
    listed = (await client.get(f"/api/game-nights/pod/{t.pod.id}", headers=auth(t[0]))).json()
    assert listed[0]["winners"] == [] and listed[0]["mvp"] is None


async def test_old_games_without_times_or_knockouts(client):
    """Games recorded before the tracker kept durations, who went first or knockouts still make a story."""
    t = await make_table("Camden", "Aaron", "Mark")
    start = utcnow() - timedelta(hours=3)
    night = await create_night(client, t[0], t.pod, start, hours=4)
    seats = [MatchPlayer(player_id=str(p.id), player_name=p.name, deck_id=str(t.decks[str(p.id)].id),
                         deck_name=t.decks[str(p.id)].name, is_winner=i == 0) for i, p in enumerate(t.players)]
    old = Match(players=seats, winner_player_id=str(t[0].id), winner_deck_id=str(t.decks[str(t[0].id)].id),
                pod_id=str(t.pod.id), match_date=date.today(), created_at=start + timedelta(minutes=40),
                game_night_id=night["id"])
    await old.insert()

    body = (await client.get(f"/api/game-nights/{night['id']}", headers=auth(t[0]))).json()
    w = body["wrapup"]
    assert [x["player_name"] for x in body["winners"]] == ["Camden"]
    assert w["table_seconds"] == 0 and w["longest_game"] is None and w["fastest_win"] is None
    assert w["most_knockouts"] is None and w["went_first_games"] == 0
    assert body["games"][0]["duration_seconds"] is None
