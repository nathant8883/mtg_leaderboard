"""Game nights: creating, RSVPs, games counting toward the night, the wrap-up and the background loop
(see conftest for DB setup)."""
from datetime import timedelta

import pytest

from app.models.game_night import GameNight, utcnow
from app.models.match import Match
from app.services.game_nights import scheduler
from app.services.discord.parse import parse_length, parse_when
from tests.conftest import auth, make_player
from tests.night_helpers import create_night, install_fake_discord, iso, make_table, save_game

pytestmark = pytest.mark.asyncio


async def test_create_night_creator_is_going(client):
    t = await make_table("Camden", "Aaron", "Mark")
    start = utcnow() + timedelta(days=2)
    night = await create_night(client, t[0], t.pod, start, location="2012 Bradford Dr")

    assert night["status"] == "upcoming"
    assert night["host_player_id"] == str(t[0].id) and night["host_name"] == "Camden"
    assert [(r["display_name"], r["answer"]) for r in night["rsvps"]] == [("Camden", "going")]
    assert night["my_rsvp"] == "going"
    assert night["starts_at"].endswith(("Z", "+00:00"))
    assert night["games"] == [] and night["wrapup"] is None


async def test_only_pod_members_see_or_make_nights(client):
    t = await make_table("Camden", "Aaron", "Mark")
    outsider = await make_player("Zed")
    start = utcnow() + timedelta(days=1)
    r = await client.post("/api/game-nights/", headers=auth(outsider), json={
        "pod_id": str(t.pod.id), "starts_at": iso(start), "ends_at": iso(start + timedelta(hours=3))})
    assert r.status_code == 403
    night = await create_night(client, t[0], t.pod, start)
    assert (await client.get(f"/api/game-nights/{night['id']}", headers=auth(outsider))).status_code == 403


async def test_night_must_end_after_it_starts(client):
    t = await make_table("Camden", "Aaron", "Mark")
    start = utcnow() + timedelta(days=1)
    r = await client.post("/api/game-nights/", headers=auth(t[0]), json={
        "pod_id": str(t.pod.id), "starts_at": iso(start), "ends_at": iso(start)})
    assert r.status_code == 400


async def test_rsvp_replaces_earlier_answer(client):
    t = await make_table("Camden", "Aaron", "Mark")
    night = await create_night(client, t[0], t.pod, utcnow() + timedelta(days=1))
    url = f"/api/game-nights/{night['id']}/rsvp"
    await client.put(url, json={"answer": "maybe"}, headers=auth(t[1]))
    r = await client.put(url, json={"answer": "no"}, headers=auth(t[1]))
    answers = {x["display_name"]: x["answer"] for x in r.json()["rsvps"]}
    assert answers == {"Camden": "going", "Aaron": "no"}
    assert r.json()["my_rsvp"] == "no"


async def test_games_started_in_the_window_count(client):
    t = await make_table("Camden", "Aaron", "Mark")
    other = await make_table("Ann", "Bea", "Cy", pod_name="Elsewhere")
    start = utcnow() - timedelta(hours=1)
    night = await create_night(client, t[0], t.pod, start, hours=3)

    inside = await save_game(client, t, 0, start + timedelta(minutes=10))
    before = await save_game(client, t, 1, start - timedelta(minutes=30))
    elsewhere = await save_game(client, other, 0, start + timedelta(minutes=10))

    assert inside["game_night_id"] == night["id"]
    assert before["game_night_id"] is None
    assert elsewhere["game_night_id"] is None
    detail = (await client.get(f"/api/game-nights/{night['id']}", headers=auth(t[1]))).json()
    assert [g["id"] for g in detail["games"]] == [inside["id"]]
    assert detail["game_count"] == 1 and detail["status"] == "live"


async def test_night_created_afterwards_picks_up_its_games(client):
    t = await make_table("Camden", "Aaron", "Mark")
    start = utcnow() - timedelta(hours=2)
    timed = await save_game(client, t, 0, start + timedelta(minutes=5))
    untimed = await save_game(client, t, 1, None, duration=600)  # an older client: start is guessed from the save

    night = await create_night(client, t[0], t.pod, start, hours=3)
    assert {g["id"] for g in night["games"]} == {timed["id"], untimed["id"]}


async def test_retiming_and_cancelling_move_games(client):
    t = await make_table("Camden", "Aaron", "Mark")
    start = utcnow() - timedelta(hours=1)
    night = await create_night(client, t[0], t.pod, start, hours=3)
    game = await save_game(client, t, 0, start + timedelta(minutes=10))

    r = await client.put(f"/api/game-nights/{night['id']}", headers=auth(t[1]),
                         json={"starts_at": iso(start + timedelta(minutes=30))})
    assert r.status_code == 200 and r.json()["games"] == []
    assert (await Match.get(game["id"])).game_night_id is None

    r = await client.put(f"/api/game-nights/{night['id']}", headers=auth(t[1]), json={"starts_at": iso(start)})
    assert [g["id"] for g in r.json()["games"]] == [game["id"]]

    r = await client.post(f"/api/game-nights/{night['id']}/cancel", headers=auth(t[2]))
    assert r.json()["status"] == "cancelled" and r.json()["games"] == []
    later = await save_game(client, t, 1, start + timedelta(minutes=40))
    assert later["game_night_id"] is None


async def test_list_puts_coming_nights_first(client):
    t = await make_table("Camden", "Aaron", "Mark")
    now = utcnow()
    past = await create_night(client, t[0], t.pod, now - timedelta(days=7))
    soon = await create_night(client, t[0], t.pod, now + timedelta(days=1))
    later = await create_night(client, t[0], t.pod, now + timedelta(days=8))
    r = await client.get(f"/api/game-nights/pod/{t.pod.id}", headers=auth(t[1]))
    assert [n["id"] for n in r.json()] == [soon["id"], later["id"], past["id"]]


async def test_end_night_wraps_up_with_the_numbers(client):
    t = await make_table("Camden", "Aaron", "Mark", "Kyler")
    start = utcnow() - timedelta(hours=2)
    night = await create_night(client, t[0], t.pod, start, hours=4)
    await client.put(f"/api/game-nights/{night['id']}/rsvp", json={"answer": "going"}, headers=auth(t[3]))
    # Game 1: Aaron wins; Camden knocks out Mark first, Aaron knocks out Camden. Aaron went first.
    await save_game(client, t, 1, start + timedelta(minutes=5), seats=[0, 1, 2], duration=3000,
                    kills={2: 0, 0: 1}, first=1)
    # Game 2: Aaron again, quick
    await save_game(client, t, 1, start + timedelta(minutes=60), seats=[0, 1, 2], duration=1200,
                    kills={0: 1, 2: 1}, first=0)
    # Game 3: Mark
    await save_game(client, t, 2, start + timedelta(minutes=90), seats=[0, 1, 2], duration=2400)

    r = await client.post(f"/api/game-nights/{night['id']}/end", headers=auth(t[0]))
    body = r.json()
    assert body["status"] == "wrapped"
    w = body["wrapup"]
    assert w["games"] == 3 and w["table_seconds"] == 6600
    assert w["mvp"]["player_name"] == "Aaron" and w["mvp"]["wins"] == 2
    assert w["most_knockouts"] == {"player_id": str(t[1].id), "player_name": "Aaron", "count": 3}
    assert w["fastest_win"]["seconds"] == 1200 and w["longest_game"]["seconds"] == 3000
    assert w["went_first_games"] == 2 and w["went_first_wins"] == 1
    assert w["turnout"] == {"going": 2, "played": 3, "no_shows": ["Kyler"], "walk_ins": ["Aaron", "Mark"]}
    camden = next(p for p in w["players"] if p["player_name"] == "Camden")
    assert camden["first_bloods"] == 1 and camden["knockouts"] == 1

    # Ended early: a game started after it doesn't join
    late = await save_game(client, t, 0, utcnow() + timedelta(minutes=1))
    assert late["game_night_id"] is None


async def test_loop_reminds_once_and_wraps_once(client, monkeypatch):
    fake = install_fake_discord(monkeypatch)
    t = await make_table("Camden", "Aaron", "Mark")
    await t.pod.set({"discord_guild_id": "G1", "discord_channel_id": "C1"})
    start = utcnow() + timedelta(hours=5)
    night = await create_night(client, t[0], t.pod, start, hours=3)
    assert len(fake.sent("POST", "/channels/C1/messages")) == 1  # the card
    assert (await GameNight.get(night["id"])).discord_message_id

    await scheduler.tick(start - timedelta(hours=3))
    assert len(fake.sent("POST", "/channels/C1/messages")) == 1
    await scheduler.tick(start - timedelta(minutes=110))
    await scheduler.tick(start - timedelta(minutes=100))
    reminders = fake.sent("POST", "/channels/C1/messages")[1:]
    assert len(reminders) == 1 and f"<@" not in reminders[0][2]["content"]  # nobody linked yet

    # A game during the night, then the loop wraps it an hour after the end
    await save_game(client, t, 0, start + timedelta(minutes=10))
    await scheduler.tick(start + timedelta(hours=3, minutes=30))
    assert (await GameNight.get(night["id"])).wrapped_at is None
    await scheduler.tick(start + timedelta(hours=4, minutes=1))
    await scheduler.tick(start + timedelta(hours=4, minutes=2))
    stored = await GameNight.get(night["id"])
    assert stored.wrapped_at and stored.discord_wrapup_message_id
    wrapups = fake.uploads("POST", "/channels/C1/messages")
    assert len(wrapups) == 1
    _, message, files = wrapups[0]
    assert message["attachments"] == [{"id": 0, "filename": "night.png", "description": night["title"]}]
    assert message["embeds"] == [] and message["components"][0]["components"][0]["label"] == "Open in Pod Pal"
    assert files["files[0]"].startswith(b"\x89PNG")

    # A game saved late still counts, and the posted wrap-up is edited to match: the same message, a new picture
    await save_game(client, t, 1, start + timedelta(minutes=90))
    edits = fake.uploads("PATCH", f"/messages/{stored.discord_wrapup_message_id}")
    assert edits and edits[-1][1]["attachments"][0]["filename"] == "night.png"
    assert edits[-1][2]["files[0]"].startswith(b"\x89PNG") and edits[-1][2]["files[0]"] != files["files[0]"]
    assert len(fake.uploads("POST", "/channels/C1/messages")) == 1


async def test_picking_a_channel_posts_the_nights_still_ahead(client, monkeypatch):
    fake = install_fake_discord(monkeypatch)
    t = await make_table("Camden", "Aaron", "Mark")
    await t.pod.set({"discord_guild_id": "G1"})  # connected, no channel picked yet
    now = utcnow()
    ahead = await create_night(client, t[0], t.pod, now + timedelta(days=5))
    live = await create_night(client, t[0], t.pod, now - timedelta(hours=1))
    past = await create_night(client, t[0], t.pod, now - timedelta(days=7))
    off = await create_night(client, t[0], t.pod, now + timedelta(days=6))
    await client.post(f"/api/game-nights/{off['id']}/cancel", headers=auth(t[0]))
    assert not fake.sent("POST", "/messages")

    async def pick(channel_id: str):
        r = await client.put(f"/api/discord/pods/{t.pod.id}/channel", json={"channel_id": channel_id}, headers=auth(t[0]))
        assert r.status_code == 200 and r.json()["channel_id"] == channel_id

    await pick("C2")
    assert len(fake.sent("POST", "/channels/C2/messages")) == 2
    for night in (ahead, live):
        stored = await GameNight.get(night["id"])
        assert stored.discord_channel_id == "C2" and stored.discord_message_id
    for night in (past, off):
        assert (await GameNight.get(night["id"])).discord_channel_id is None

    # Picked again, or changed: a night already posted stays where it is
    await pick("C2")
    await pick("C1")
    assert len(fake.sent("POST", "/messages")) == 2


async def test_reminder_and_wrapup_use_the_pods_channel_when_the_night_has_none(client, monkeypatch):
    fake = install_fake_discord(monkeypatch)
    t = await make_table("Camden", "Aaron", "Mark")
    start = utcnow() + timedelta(hours=5)
    night = await create_night(client, t[0], t.pod, start, hours=3)
    await t.pod.set({"discord_guild_id": "G1", "discord_channel_id": "C1"})

    await scheduler.tick(start - timedelta(minutes=110))
    assert len(fake.sent("POST", "/channels/C1/messages")) == 1
    assert (await GameNight.get(night["id"])).discord_channel_id == "C1"

    # Nothing saved from the reminder: the wrap-up finds the channel by itself
    await (await GameNight.get(night["id"])).set({GameNight.discord_channel_id: None})
    await save_game(client, t, 0, start + timedelta(minutes=10))
    await scheduler.tick(start + timedelta(hours=4, minutes=1))
    assert len(fake.uploads("POST", "/channels/C1/messages")) == 1
    stored = await GameNight.get(night["id"])
    assert stored.discord_channel_id == "C1" and stored.discord_wrapup_message_id


async def test_editing_an_old_night_never_posts_its_wrapup(client, monkeypatch):
    fake = install_fake_discord(monkeypatch)
    t = await make_table("Camden", "Aaron", "Mark")
    start = utcnow() - timedelta(days=30)
    night = await create_night(client, t[0], t.pod, start)
    await save_game(client, t, 0, start + timedelta(minutes=10))
    await scheduler.tick()  # wrapped before the pod had Discord
    await t.pod.set({"discord_guild_id": "G1", "discord_channel_id": "C1"})

    await client.put(f"/api/game-nights/{night['id']}", json={"title": "Renamed"}, headers=auth(t[0]))
    await save_game(client, t, 1, start + timedelta(minutes=90))
    assert not fake.sent("POST", "/messages")


async def test_rsvp_in_app_edits_the_discord_card(client, monkeypatch):
    fake = install_fake_discord(monkeypatch)
    t = await make_table("Camden", "Aaron", "Mark")
    await t.pod.set({"discord_guild_id": "G1", "discord_channel_id": "C1"})
    await t[1].set({"discord_id": "D-AARON"})
    night = await create_night(client, t[0], t.pod, utcnow() + timedelta(days=1))
    assert night["discord_url"].startswith("https://discord.com/channels/G1/C1/")

    await client.put(f"/api/game-nights/{night['id']}/rsvp", json={"answer": "maybe"}, headers=auth(t[1]))
    edit = fake.sent("PATCH", "/channels/C1/messages/")[-1][2]
    maybe = next(f for f in edit["embeds"][0]["fields"] if f["name"].startswith("Maybe"))
    assert maybe["value"] == "<@D-AARON>"


def test_parse_when_and_length():
    from datetime import datetime

    now = datetime(2026, 11, 30, 20, 0)  # Mon Nov 30, 2pm in Chicago
    when = parse_when("Tuesday 6pm", "America/Chicago", now=now)
    assert when == datetime(2026, 12, 2, 0, 0)  # Tue Dec 1 6pm CST = Dec 2 00:00 UTC
    assert parse_when("not a time at all qq", "America/Chicago", now=now) is None
    assert parse_length("3h 30m") == 210
    assert parse_length("3.5 hours") == 210
    assert parse_length("3:30") == 210
    assert parse_length("4") == 240
    assert parse_length("90") == 90
    assert parse_length("") is None



async def test_games_in_overtime_count_when_someone_from_the_night_plays(client):
    t = await make_table("Camden", "Aaron", "Mark", "Kyler", "Lee", "Max")
    start = utcnow() - timedelta(hours=7)
    night = await create_night(client, t[0], t.pod, start, hours=3)  # Camden made it: going
    await save_game(client, t, 1, start + timedelta(minutes=10), seats=[1, 2, 5])  # Aaron, Mark, Max walk in

    with_mark = await save_game(client, t, 3, start + timedelta(hours=4), seats=[2, 3, 4])
    strangers = await save_game(client, t, 3, start + timedelta(hours=4), seats=[3, 4])
    too_late = await save_game(client, t, 0, start + timedelta(hours=6, minutes=10), seats=[0, 1, 2])
    assert with_mark["game_night_id"] == night["id"]
    assert strangers["game_night_id"] is None  # Kyler and Lee weren't part of the night
    assert too_late["game_night_id"] is None


async def test_overtime_is_picked_up_when_a_night_is_made_afterwards(client):
    t = await make_table("Camden", "Aaron", "Mark")
    start = utcnow() - timedelta(hours=7)
    early = await save_game(client, t, 0, start + timedelta(minutes=20))
    late = await save_game(client, t, 1, start + timedelta(hours=3, minutes=30))
    night = await create_night(client, t[1], t.pod, start, hours=3)
    assert {g["id"] for g in night["games"]} == {early["id"], late["id"]}


async def test_a_night_ended_by_hand_has_no_overtime(client):
    t = await make_table("Camden", "Aaron", "Mark")
    tonight = await create_night(client, t[0], t.pod, utcnow() - timedelta(hours=1), hours=3)
    r = await client.post(f"/api/game-nights/{tonight['id']}/end", headers=auth(t[0]))
    assert r.json()["status"] == "wrapped"
    after = await save_game(client, t, 0, utcnow() + timedelta(minutes=5))
    assert after["game_night_id"] is None
