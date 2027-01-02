"""Deleting a pod that still has members: who may, what happens to them, its games and its nights
(see conftest for DB setup)."""
from datetime import timedelta

import pytest

from app.models.game_night import GameNight, utcnow
from app.models.match import Match
from app.models.player import Player
from app.models.pod import Pod
from app.services.game_nights import effects, scheduler
from tests.conftest import auth, make_player
from tests.night_helpers import create_night, install_fake_discord, make_table, save_game

pytestmark = pytest.mark.asyncio


async def test_everyone_loses_a_deleted_pod(client):
    t = await make_table("Camden", "Aaron", "Mark")
    other = Pod(name="Other", creator_id=str(t[1].id), admin_ids=[str(t[1].id)], member_ids=[str(t[1].id), str(t[2].id)])
    await other.insert()
    await t[1].set({Player.pod_ids: [str(t.pod.id), str(other.id)]})
    # Mark is looking at the other pod already
    await t[2].set({Player.pod_ids: [str(t.pod.id), str(other.id)], Player.current_pod_id: str(other.id)})

    assert (await client.delete(f"/api/pods/{t.pod.id}", headers=auth(t[0]))).status_code == 204

    assert await Pod.get(t.pod.id) is None
    after = [await Player.get(p.id) for p in t.players]
    assert [p.pod_ids for p in after] == [[], [str(other.id)], [str(other.id)]]
    assert [p.current_pod_id for p in after] == [None, str(other.id), str(other.id)]


async def test_only_the_creator_or_a_superuser_deletes(client):
    t = await make_table("Camden", "Aaron", "Mark")
    await t.pod.set({Pod.admin_ids: [str(t[0].id), str(t[1].id)]})
    for player in (t[1], t[2]):  # a plain admin, a member
        assert (await client.delete(f"/api/pods/{t.pod.id}", headers=auth(player))).status_code == 403
    assert await Pod.get(t.pod.id) is not None

    boss = await make_player("Boss")
    await boss.set({Player.is_superuser: True})
    assert (await client.delete(f"/api/pods/{t.pod.id}", headers=auth(boss))).status_code == 204


async def test_a_deleted_pods_games_are_left_alone(client):
    t = await make_table("Camden", "Aaron", "Mark")
    await create_night(client, t[0], t.pod, utcnow() - timedelta(hours=1), hours=4)
    await save_game(client, t, 0, utcnow() - timedelta(minutes=30))
    await save_game(client, t, 1, utcnow() - timedelta(days=9))
    games = Match.get_pymongo_collection()
    before = [doc async for doc in games.find().sort("_id")]
    assert len(before) == 2 and before[0]["game_night_id"]

    assert (await client.delete(f"/api/pods/{t.pod.id}", headers=auth(t[0]))).status_code == 204
    assert [doc async for doc in games.find().sort("_id")] == before


async def test_coming_nights_are_cancelled_quietly(client, monkeypatch):
    fake = install_fake_discord(monkeypatch)
    t = await make_table("Camden", "Aaron", "Mark")
    elsewhere = await make_table("Ann", "Bea", "Cy", pod_name="Elsewhere")
    await t.pod.set({Pod.discord_guild_id: "G1", Pod.discord_channel_id: "C2"})
    now = utcnow()
    coming = await create_night(client, t[0], t.pod, now + timedelta(days=7))
    under_way = await create_night(client, t[0], t.pod, now - timedelta(hours=1))
    past = await create_night(client, t[0], t.pod, now - timedelta(days=3))
    theirs = await create_night(client, elsewhere[0], elsewhere.pod, now + timedelta(days=7))
    # A night with no card in Discord doesn't get one now
    cardless = GameNight(pod_id=str(t.pod.id), starts_at=now + timedelta(days=8), ends_at=now + timedelta(days=8, hours=3))
    await cardless.insert()
    kept = [under_way["id"], past["id"], theirs["id"]]
    before = {i: (await GameNight.get(i)).model_dump() for i in kept}

    pushes = []

    async def push(*args, **kwargs):
        pushes.append(args)

    monkeypatch.setattr(effects, "notify", push)
    fake.calls.clear()

    assert (await client.delete(f"/api/pods/{t.pod.id}", headers=auth(t[0]))).status_code == 204

    night = await GameNight.get(coming["id"])
    assert night.status() == "cancelled" and (await GameNight.get(cardless.id)).status() == "cancelled"
    assert {i: (await GameNight.get(i)).model_dump() for i in kept} == before
    # Its card turns into its cancelled state, in place, and that is all Discord hears
    assert [(c[0], c[1].rsplit("/", 1)[-1]) for c in fake.calls] == [("PATCH", night.discord_message_id)]
    assert "Cancelled" in str(fake.calls[0][2])

    # Nobody is reminded when the day comes
    fake.calls.clear()
    await GameNight.find({"_id": {"$ne": night.id}, "pod_id": {"$ne": str(t.pod.id)}}).delete()
    await GameNight.find({"_id": {"$in": [(await GameNight.get(i)).id for i in kept[:2]]}}).delete()
    await scheduler.tick(now + timedelta(days=7) - timedelta(hours=1))
    await scheduler.tick(now + timedelta(days=9))
    assert pushes == [] and fake.calls == []


async def test_figures_are_the_pods_own(client):
    """A player in two pods: each pod's page counts only the games played in it."""
    t = await make_table("Camden", "Aaron", "Mark")
    other = await make_table("Ann", "Bea", "Cy", pod_name="Elsewhere")
    boss = await make_player("Boss")
    await boss.set({Player.is_superuser: True})
    await save_game(client, t, 0, utcnow() - timedelta(hours=1))
    await save_game(client, t, 1, utcnow() - timedelta(hours=3), seats=[0, 1])
    await save_game(client, other, 0, utcnow() - timedelta(hours=2))

    pods = (await client.get("/api/admin/totals", headers=auth(boss))).json()["pods"]
    assert pods[str(t.pod.id)]["players"] == {str(t[0].id): 2, str(t[1].id): 2, str(t[2].id): 1}
    assert pods[str(other.pod.id)]["games"] == 1

    # A member, who has no admin figures, reads the pod's from the pod
    assert (await client.get("/api/admin/totals", headers=auth(t[2]))).json()["pods"] == {}
    detail = (await client.get(f"/api/pods/{t.pod.id}", headers=auth(t[2]))).json()
    assert (detail["games"], detail["seasons"]) == (2, 1)
