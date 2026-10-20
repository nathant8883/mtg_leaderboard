"""
Response-model contract tests for the leaderboard, analytics and seasons routers.

Covers branches the contract snapshot (tests/contract/api_snapshot.py) doesn't
hit. Runs under STRICT_RESPONSE_MODELS=1 (see conftest), so a response with a
field its model doesn't declare fails with a 500.
"""
from datetime import date

import pytest

from app.config import settings
from app.models.match import Match, MatchPlayer
from app.models.player import Player
from app.models.pod import Pod
from tests.conftest import auth, make_player
from tests.contract.api_snapshot import MATCHES, seed

TODAY = date(2026, 10, 20)  # Season 1; the Founder's Season (0) is complete


@pytest.fixture
def season_today(monkeypatch):
    monkeypatch.setattr(settings, "season_today_override", TODAY)


async def seed_with_matches(client) -> dict:
    """The snapshot seed plus its matches, recorded through the API (so Elo is computed)."""
    s = await seed()
    players, decks, alice = s["players"], s["decks"], s["players"][0]
    for d, seats in MATCHES:
        r = await client.post("/api/matches/", headers=auth(alice), json={
            "player_deck_pairs": [{"player_id": str(players[p].id), "deck_id": str(decks[dk].id)} for p, dk in seats],
            "winner_player_id": str(players[seats[0][0]].id),
            "winner_deck_id": str(decks[seats[0][1]].id),
            "match_date": d.isoformat(),
        })
        assert r.status_code == 201, r.text
    # Season awards are finalized lazily by season-aware reads
    assert (await client.get("/api/seasons/", headers=auth(alice))).status_code == 200
    return s


async def pod_with(*players: Player) -> Pod:
    pod = Pod(name="Pod", creator_id=str(players[0].id), admin_ids=[str(players[0].id)],
              member_ids=[str(p.id) for p in players])
    await pod.insert()
    for p in players:
        await p.set({Player.current_pod_id: str(pod.id)})
    return pod


async def add_match(pod: Pod, winner: Player, *others: Player, d: date = date(2026, 10, 5)) -> None:
    seats = [winner, *others]
    await Match(
        players=[MatchPlayer(player_id=str(p.id), player_name=p.name, deck_id=f"deck-{p.name}",
                             deck_name=f"{p.name}'s deck", is_winner=p is winner) for p in seats],
        winner_player_id=str(winner.id),
        winner_deck_id=f"deck-{winner.name}",
        pod_id=str(pod.id),
        match_date=d,
    ).insert()


# --- leaderboard ---------------------------------------------------------------

@pytest.mark.asyncio
async def test_leaderboards_all_time_and_past_season(client, season_today):
    s = await seed_with_matches(client)
    alice = s["players"][0]

    for path in ["/api/leaderboard/players?season=all", "/api/leaderboard/players?season=1"]:
        r = await client.get(path, headers=auth(alice))
        assert r.status_code == 200, r.text
        rows = r.json()
        assert rows and {"player_id", "win_rate", "elo", "elo_change", "ranked", "season_badges"} <= rows[0].keys()
        assert all(isinstance(row["win_rate"], float) for row in rows)

    for path in ["/api/leaderboard/decks?season=all", "/api/leaderboard/decks?season=0"]:
        r = await client.get(path, headers=auth(alice))
        assert r.status_code == 200, r.text
        rows = r.json()
        assert rows and {"deck_id", "commander", "colors", "win_rate", "season_badges"} <= rows[0].keys()

    r = await client.get("/api/leaderboard/decks?season=0", headers=auth(alice))
    badges = [b for row in r.json() for b in row["season_badges"]]
    assert badges and all(b["award_type"] == "deck_placement" for b in badges)


@pytest.mark.asyncio
async def test_stats_without_pod_and_for_past_season(client, season_today):
    r = await client.get("/api/leaderboard/stats")
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["total_games"] == 0
    assert body["avg_pod_size"] == 0 and isinstance(body["avg_pod_size"], int)
    assert body["current_leader"] is None and body["pod_balance"] is None
    assert body["season"]["number"] == 1 and "finalized" not in body["season"]

    s = await seed_with_matches(client)
    r = await client.get("/api/leaderboard/stats?season=0", headers=auth(s["players"][0]))
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["season"]["number"] == 0 and body["total_games"] == 7
    assert body["pod_balance"]["status"] in ("Healthy", "Uneven", "Dominated")
    assert body["elo_leader"]["elo"] > 1000


# --- seasons -------------------------------------------------------------------

@pytest.mark.asyncio
async def test_recap_seen_clears_pending(client, season_today):
    s = await seed_with_matches(client)
    alice = s["players"][0]

    pending = (await client.get("/api/seasons/recap/pending/", headers=auth(alice))).json()
    assert pending["season"]["number"] == 0 and pending["rank"] == 1

    r = await client.post("/api/seasons/0/recap/seen/", headers=auth(alice))
    assert r.status_code == 200 and r.json() == {"ok": True}

    r = await client.get("/api/seasons/recap/pending/", headers=auth(alice))
    assert r.status_code == 200 and r.json() is None

    # The current season hasn't ended, so it can't be dismissed
    assert (await client.post("/api/seasons/1/recap/seen/", headers=auth(alice))).status_code == 400


@pytest.mark.asyncio
async def test_recap_for_player_who_did_not_play(client, season_today):
    s = await seed_with_matches(client)
    newbie = await make_player("Newbie")
    await s["pod"].set({Pod.member_ids: s["pod"].member_ids + [str(newbie.id)]})
    await newbie.set({Player.current_pod_id: str(s["pod"].id)})

    r = await client.get("/api/seasons/0/recap/", headers=auth(newbie))
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["games_played"] == 0 and body["games_needed"] == 4
    assert body["win_rate"] == 0 and isinstance(body["win_rate"], int)
    assert body["rank"] is None and body["top_deck"] is None and body["elo"] is None
    assert body["awards"] == [] and body["champion"]["player_name"] == "Alice"

    r = await client.get("/api/seasons/recap/pending/", headers=auth(newbie))
    assert r.status_code == 200 and r.json() is None


@pytest.mark.asyncio
async def test_award_stats_keys_depend_on_award_type(client, season_today):
    s = await seed_with_matches(client)
    alice, deck = s["players"][0], s["decks"][0]

    r = await client.get(f"/api/seasons/awards/?deck_id={deck.id}")
    assert r.status_code == 200, r.text
    (award,) = r.json()
    assert award["award_type"] == "deck_placement" and award["pod_name"] == "Friday Night"
    assert set(award["stats"]) == {"games_played", "wins", "losses", "win_rate"}

    hof = (await client.get("/api/seasons/hall-of-fame/", headers=auth(alice))).json()
    assert [h["season"]["number"] for h in hof] == [0]
    by_type = {a["award_type"]: a for a in hof[0]["awards"]}
    assert "pod_name" not in by_type["peak_elo"]
    assert set(by_type["peak_elo"]["stats"]) == {"games_played", "wins", "peak_elo", "elo"}

    assert (await client.get("/api/seasons/awards/")).status_code == 400


@pytest.mark.asyncio
async def test_refinalize_all_pods(client, season_today):
    s = await seed_with_matches(client)
    r = await client.post("/api/seasons/0/finalize/?pod_id=all", headers=auth(s["root"]))
    assert r.status_code == 200, r.text
    assert r.json() == {"season": 0, "awards_by_pod": {str(s["pod"].id): 7}}


@pytest.mark.asyncio
async def test_season_list_and_standings_without_pod(client, season_today):
    body = (await client.get("/api/seasons/")).json()
    assert body["today"] == "2026-10-20"
    assert all(s["finalized"] is False for s in body["seasons"])

    r = await client.get("/api/seasons/0/standings/?limit=1")
    assert r.status_code == 200, r.text
    assert r.json()["players"] == [] and r.json()["total_games"] == 0


# --- analytics -----------------------------------------------------------------

@pytest.mark.asyncio
async def test_analytics_without_pod(client):
    assert (await client.get("/api/analytics/elo/leaderboard")).json() == []
    assert (await client.get("/api/analytics/elo/leader")).json() is None
    assert (await client.get("/api/analytics/pod-balance")).json() == {"score": 0, "status": "No pod", "details": {}}
    assert (await client.get("/api/analytics/rising-star")).json() == {
        "player": None, "elo_gain": 0, "reason": "No pod context"
    }
    assert (await client.get("/api/analytics/players/x/kingmaker")).json() == {"kingmaker_for": [], "analyzed_games": 0}


@pytest.mark.asyncio
async def test_analytics_small_pod(client):
    a, b, c = await make_player("Ann"), await make_player("Ben"), await make_player("Cy")
    pod = await pod_with(a, b, c)
    for _ in range(3):
        await add_match(pod, a, b, c)

    r = await client.get("/api/analytics/pod-balance", headers=auth(a))
    assert r.status_code == 200, r.text
    assert r.json() == {"score": 0, "status": "Insufficient data", "details": {"games_analyzed": 3, "min_required": 5}}

    r = await client.get(f"/api/analytics/players/{a.id}/kingmaker", headers=auth(a))
    assert r.json() == {"kingmaker_for": [], "analyzed_games": 3, "reason": "Insufficient match history"}

    r = await client.get("/api/analytics/rising-star", headers=auth(a))
    assert r.json() == {"player": None, "elo_gain": 0, "reason": "No positive gains in window"}

    # One winner only: Gini is the int 0, which must stay an int
    for _ in range(2):
        await add_match(pod, a, b, c)
    body = (await client.get("/api/analytics/pod-balance", headers=auth(a))).json()
    assert body["score"] == 100 and body["status"] == "Healthy"
    assert body["details"]["gini_coefficient"] == 0 and isinstance(body["details"]["gini_coefficient"], int)
    assert body["details"]["dominant_player"] is None


@pytest.mark.asyncio
async def test_pod_balance_dominant_player(client):
    x, y, z = await make_player("Xan"), await make_player("Yu"), await make_player("Zed")
    pod = await pod_with(x, y, z)
    for winner in [x] * 8 + [y, z]:
        await add_match(pod, winner, *[p for p in (x, y, z) if p is not winner])

    r = await client.get("/api/analytics/pod-balance", headers=auth(y))
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["status"] == "Uneven"
    assert body["details"]["dominant_player"] == {
        "player_id": str(x.id), "player_name": "Xan", "wins": 8, "win_rate": 80.0
    }


@pytest.mark.asyncio
async def test_kingmaker_relationships(client):
    t, b, c, d = [await make_player(n) for n in ("Tia", "Bo", "Cal", "Dee")]
    pod = await pod_with(t, b, c, d)
    for winner in [b] * 6 + [c] * 4:
        await add_match(pod, winner, *[p for p in (t, b, c) if p is not winner])
    for winner in [d] * 4 + [b]:
        await add_match(pod, winner, *[p for p in (b, c, d) if p is not winner])

    r = await client.get(f"/api/analytics/players/{t.id}/kingmaker", headers=auth(t))
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["analyzed_games"] == 15 and "reason" not in body
    rows = {row["player_name"]: row for row in body["kingmaker_for"]}
    assert set(rows) == {"Bo", "Cal"}
    assert rows["Bo"]["lift_percentage"] == 200.0 and rows["Bo"]["games_together"] == 10
    assert rows["Cal"]["win_rate_without"] == 0.0 and isinstance(rows["Cal"]["win_rate_without"], float)
