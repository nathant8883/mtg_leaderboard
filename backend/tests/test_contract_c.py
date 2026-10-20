"""Pod Dynamics response models: branches the contract snapshot doesn't reach.

Each rich-data call is also compared to the handler's raw return value, so a
model can't silently change a key set or turn an int 0 into 0.0.
"""
import json
from datetime import date, datetime, timedelta

import pytest

from app.models.analytics import EloHistoryEntry, PlayerEloRating
from app.models.match import Match, MatchPlayer
from app.models.player import Player
from app.models.pod import Pod
from app.routers import pod_dynamics
from app.services.seasons import parse_season_param, season_today
from tests.conftest import auth, make_player

pytestmark = pytest.mark.asyncio

BASE = "/api/pod-dynamics"
SEASONED = ["elo-history", "player-trends", "overview", "matchups", "games-together", "deck-stats",
            "color-stats", "insights", "elimination-stats"]
ALL_PATHS = SEASONED + ["calendar"]

HANDLERS = {
    "elo-history": pod_dynamics.get_elo_history,
    "player-trends": pod_dynamics.get_player_trends,
    "overview": pod_dynamics.get_pod_dynamics_overview,
    "matchups": pod_dynamics.get_head_to_head_matchups,
    "games-together": pod_dynamics.get_games_together_stats,
    "deck-stats": pod_dynamics.get_deck_stats,
    "color-stats": pod_dynamics.get_color_stats,
    "insights": pod_dynamics.get_auto_insights,
    "calendar": pod_dynamics.get_play_frequency_calendar,
    "elimination-stats": pod_dynamics.get_elimination_stats,
}
COLORS = [["W", "U"], ["B"], ["R", "G"], [], ["W", "U", "B", "R", "G"]]


async def make_pod(players: list[Player]) -> Pod:
    pod = Pod(name="Pod C", creator_id=str(players[0].id), admin_ids=[str(players[0].id)],
              member_ids=[str(p.id) for p in players])
    await pod.insert()
    for p in players:
        await p.set({Player.pod_ids: [str(pod.id)], Player.current_pod_id: str(pod.id)})
    return pod


async def add_match(pod: Pod, seats: list[Player], days_ago: int, duration: int | None = None,
                    killer: Player | None = None, placements: bool = True, first: int | None = 0) -> Match:
    """Seats in finishing order, winner first. `killer` kills everyone they outlast; the rest scoop."""
    winner = seats[0]
    mps = []
    for i, p in enumerate(seats):
        mp = MatchPlayer(player_id=str(p.id), player_name=p.name, deck_id=f"deck-{p.id}",
                         deck_name=f"{p.name}'s deck", deck_colors=COLORS[ord(p.name[0]) % len(COLORS)],
                         is_winner=i == 0, elimination_order=(i + 1) if placements else None)
        if i > 0 and placements:
            if killer is not None and killer is not p and seats.index(killer) < i:
                mp.eliminated_by_player_id = str(killer.id)
                mp.elimination_type = "kill"
            else:
                mp.elimination_type = "scoop"
        mps.append(mp)
    match = Match(players=mps, winner_player_id=str(winner.id), winner_deck_id=f"deck-{winner.id}",
                  pod_id=str(pod.id), match_date=date.today() - timedelta(days=days_ago),
                  duration_seconds=duration, first_player_position=first,
                  created_at=datetime.utcnow() - timedelta(days=days_ago))
    await match.insert()
    return match


async def assert_matches_handler(client, path: str, viewer: Player, **params):
    """Response must be 200 and serialize exactly like the handler's own return value"""
    r = await client.get(f"{BASE}/{path}", headers=auth(viewer), params=params)
    assert r.status_code == 200, (path, params, r.text)
    viewer = await Player.get(viewer.id)
    kwargs = {"current_player": viewer}
    if path != "calendar":
        kwargs["scope"] = parse_season_param(params.get("season"), season_today())
    if "player_id" in params or path in ("elo-history", "player-trends", "games-together"):
        kwargs["player_id"] = params.get("player_id")
    raw = await HANDLERS[path](**kwargs)
    assert json.dumps(r.json(), sort_keys=True) == json.dumps(raw, sort_keys=True), path
    return r.json()


async def test_no_player_or_no_pod(client):
    loner = await make_player("Loner")
    for path in ALL_PATHS:
        r = await client.get(f"{BASE}/{path}")
        assert r.status_code == 200, (path, r.text)
        await assert_matches_handler(client, path, loner)


async def test_pod_without_matches(client):
    a, b = await make_player("Ann"), await make_player("Ben")
    await make_pod([a, b])
    for path in ALL_PATHS:
        body = await assert_matches_handler(client, path, a)
        if path in ("insights", "calendar"):
            assert body.get("pod_health", body.get("stats")) == {}
    for path in SEASONED:
        await assert_matches_handler(client, path, a, season="all")
    trends = await assert_matches_handler(client, "player-trends", a, season="all")
    assert "games_with_placement_data" not in trends


async def test_bad_season_is_422(client):
    a = await make_player("Ann")
    r = await client.get(f"{BASE}/overview", headers=auth(a), params={"season": "nope"})
    assert r.status_code == 422


async def test_rich_pod(client):
    """Cold streak, rising, underdog, dominant, quick games, consistency,
    hunting pairs, best partner / nemesis, all-time Elo"""
    a, b, c, d, e = [await make_player(n) for n in ("Ann", "Ben", "Cat", "Dov", "Eli")]
    outsider = await make_player("Out")
    pod = await make_pod([a, b, c, d, e, outsider])
    await outsider.set({Player.current_pod_id: str(pod.id)})

    # Older games: long, Ann wins a few, Eli (newcomer) wins 2 of 3
    for k in range(10):
        seats = [b, a, c, d] if k % 3 else [a, b, c, d]
        await add_match(pod, seats, days_ago=200 - k * 5, duration=3600, killer=a, first=k % 4)
    for k in range(3):
        seats = [e, a, b] if k < 2 else [a, e, b]
        await add_match(pod, seats, days_ago=140 - k, duration=3600, killer=a, first=None)
    # Recent games: short, Ann on a tear, Dov never wins
    for k in range(10):
        seats = [a, b, c, d] if k != 4 else [c, a, b, d]
        await add_match(pod, seats, days_ago=30 - k, duration=900, killer=a, first=k % 4)
    # One game with no placement or duration data
    await add_match(pod, [b, c, d], days_ago=25, placements=False)

    await PlayerEloRating(player_id=str(a.id), pod_id=str(pod.id), current_elo=1123.4, peak_elo=1130.6,
                          lowest_elo=987.2, games_rated=24).insert()
    await EloHistoryEntry(player_id=str(a.id), pod_id=str(pod.id), match_id="m1", elo_before=1000.0,
                          elo_after=1012.5, elo_change=12.5).insert()

    for season in ("all", "current", None):
        params = {"season": season} if season else {}
        for path in SEASONED:
            await assert_matches_handler(client, path, a, **params)
        for pid in (b, e, outsider):
            for path in ("elo-history", "player-trends", "games-together"):
                await assert_matches_handler(client, path, a, player_id=str(pid.id), **params)
    await assert_matches_handler(client, "calendar", a)

    insights = await assert_matches_handler(client, "insights", a, season="all")
    types = {i["type"] for i in insights["insights"]}
    assert {"cold_streak", "rising", "underdog", "dominant", "duration"} <= types, types
    trends = await assert_matches_handler(client, "player-trends", a, season="all")
    assert trends["consistency"]["games_analyzed"] >= 5
    elim = await assert_matches_handler(client, "elimination-stats", a, season="all")
    assert elim["hunting_pairs"] and elim["hunting_pairs"][0]["label"] == "Arch-Nemesis"
    together = await assert_matches_handler(client, "games-together", a, season="all")
    assert together["best_partner"] and together["nemesis"]
    elo = await assert_matches_handler(client, "elo-history", a, season="all")
    assert elo["history"] and elo["current_elo"] == 1123


async def test_balanced_pod_and_longer_games(client):
    """Tight race, longer recent games; then an undefeated player (hot streak, balance 0)"""
    a, b, c = [await make_player(n) for n in ("Ann", "Ben", "Cat")]
    pod = await make_pod([a, b, c])
    for k in range(18):
        seats = [[a, b, c], [b, c, a], [c, a, b]][k % 3]
        await add_match(pod, seats, days_ago=60 - k, duration=600 if k < 8 else 3000,
                        killer=seats[0], first=k % 3)
    for season in ("all", None):
        params = {"season": season} if season else {}
        for path in SEASONED:
            await assert_matches_handler(client, path, a, **params)
    insights = await assert_matches_handler(client, "insights", a, season="all")
    types = {i["type"] for i in insights["insights"]}
    assert {"rivalry", "duration"} <= types, types

    # One player wins everything: pod balance takes the `else 0` branch
    d, e, f = [await make_player(n) for n in ("Dee", "Eve", "Fay")]
    pod2 = await make_pod([d, e, f])
    for k in range(6):
        await add_match(pod2, [d, e, f] if k % 2 else [d, f, e], days_ago=10 + k, killer=d)
    overview = await assert_matches_handler(client, "overview", d, season="all")
    assert overview["pod_balance_score"] == 0 and overview["avg_duration_minutes"] is None
    insights = await assert_matches_handler(client, "insights", d, season="all")
    assert "streak" in {i["type"] for i in insights["insights"]}
    for path in SEASONED:
        await assert_matches_handler(client, path, d, season="all")
