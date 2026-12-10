"""Deck tiers on GET /api/pod-dynamics/deck-stats: one entry per deck, tiered by Pilot Score."""
from datetime import date

import pytest

from app.config import settings
from app.models.match import Match, MatchPlayer
from app.models.player import Deck, Player
from app.models.pod import Pod
from app.services.power import pod_power
from app.services.power.pod_power import TIER_CUTS, TIER_MIN_GAMES, tier_for
from tests.conftest import auth, make_player

TODAY = date(2026, 12, 8)  # Season 1
IN_SEASON = date(2026, 11, 10)
EARLIER = date(2026, 9, 10)  # Founder's Season


@pytest.fixture(autouse=True)
def setup(monkeypatch):
    monkeypatch.setattr(settings, "season_today_override", TODAY)
    pod_power.clear()
    yield
    pod_power.clear()


def test_tier_cuts():
    assert [cut for _, cut in TIER_CUTS] == [1.5, 0.5, -0.5, -1.5]
    games = TIER_MIN_GAMES
    assert [tier_for(m, games) for m in (2.0, 1.5, 1.49, 0.5, 0.0, -0.5, -0.51, -1.5, -1.51)] == [
        "S", "S", "A", "A", "B", "B", "C", "C", "D"]
    assert tier_for(3.0, games - 1) == "?"


async def add_game(pod: Pod, seats: list[tuple[Player, Deck, str]], winner: Deck, d: date = IN_SEASON) -> None:
    """`seats` are (player, deck, the deck's name at the time)."""
    await Match(
        players=[MatchPlayer(player_id=str(p.id), player_name=p.name, deck_id=str(deck.id), deck_name=name,
                             deck_colors=["G"], is_winner=deck.id == winner.id) for p, deck, name in seats],
        winner_player_id=next(str(p.id) for p, deck, _ in seats if deck.id == winner.id),
        winner_deck_id=str(winner.id), pod_id=str(pod.id), match_date=d,
    ).insert()


async def seed() -> dict:
    alice, bob, cara, dan = [await make_player(n) for n in ("Alice", "Bob", "Cara", "Dan")]
    pod = await Pod(name="Pod", creator_id=str(alice.id), admin_ids=[str(alice.id)],
                    member_ids=[str(p.id) for p in (alice, bob, cara, dan)]).insert()
    for p in (alice, bob, cara, dan):
        await p.set({Player.current_pod_id: str(pod.id), Player.pod_ids: [str(pod.id)]})

    async def deck(name, owner):
        return await Deck(name=name, player_id=str(owner.id), commander=f"{name} Commander").insert()

    # Bob's and Cara's decks share a name; Alice's was renamed after its games
    top, twin_b, twin_c = await deck("Top Renamed", alice), await deck("Twin", bob), await deck("Twin", cara)
    low, fresh = await deck("Low", dan), await deck("Fresh", dan)
    table = [(alice, top, "Top"), (bob, twin_b, "Twin"), (cara, twin_c, "Twin"), (dan, low, "Low")]
    for winner in [top] * 8 + [twin_b] * 2 + [twin_c] * 2:
        await add_game(pod, table, winner)
    for _ in range(2):
        await add_game(pod, table[:3] + [(dan, fresh, "Fresh")], fresh, EARLIER)
    return {"alice": alice, "pod": pod, "top": str(top.id), "twin_b": str(twin_b.id), "twin_c": str(twin_c.id),
            "low": str(low.id), "fresh": str(fresh.id)}


async def deck_stats(client, viewer, season="all"):
    r = await client.get("/api/pod-dynamics/deck-stats", params={"season": season}, headers=auth(viewer))
    assert r.status_code == 200, r.text
    return r.json()


@pytest.mark.asyncio
async def test_one_entry_per_deck_tiered_by_pilot_score(client):
    s = await seed()
    every = {c["deck_id"]: c for c in (await deck_stats(client, s["alice"]))["commanders"]}
    assert set(every) == {s["top"], s["twin_b"], s["twin_c"], s["low"], s["fresh"]}
    # Two decks of one name stay two decks; a renamed deck goes by its name now
    assert every[s["twin_b"]]["name"] == every[s["twin_c"]]["name"] == "Twin"
    assert every[s["twin_b"]]["players"] == ["Bob"] and every[s["twin_c"]]["players"] == ["Cara"]
    assert every[s["top"]]["name"] == "Top Renamed"
    assert (every[s["top"]]["games"], every[s["top"]]["wins"], every[s["top"]]["win_rate"]) == (14, 8, 57.1)

    assert every[s["top"]]["tier"] == "S"
    # Each lost both earlier games as well
    assert every[s["twin_b"]]["tier"] == every[s["twin_c"]]["tier"] == "C"
    assert every[s["low"]]["tier"] == "D"
    assert every[s["fresh"]]["tier"] == "?"  # two games: too few to place
    assert every[s["fresh"]]["pilot"] is not None

    # The Pilot Score is the Power tab's
    r = await client.get(f"/api/v1/power/decks/{s['top']}", headers=auth(s["alice"]))
    assert every[s["top"]]["pilot"] == r.json()["results"]


@pytest.mark.asyncio
async def test_sorted_by_tier_then_pilot_score(client):
    s = await seed()
    rows = (await deck_stats(client, s["alice"]))["commanders"]
    order = "SABCD?"
    keys = [(order.index(c["tier"]), -(c["pilot"] or 0)) for c in rows]
    assert keys == sorted(keys)
    assert rows[0]["deck_id"] == s["top"] and rows[-1]["deck_id"] == s["fresh"]


@pytest.mark.asyncio
async def test_season_scope(client):
    s = await seed()
    season = {c["deck_id"]: c for c in (await deck_stats(client, s["alice"], "current"))["commanders"]}
    assert s["fresh"] not in season
    assert season[s["top"]]["games"] == 12
    assert [season[s[d]]["tier"] for d in ("top", "twin_b", "twin_c", "low")] == ["S", "B", "B", "D"]
    earlier = {c["deck_id"]: c for c in (await deck_stats(client, s["alice"], "0"))["commanders"]}
    assert set(earlier) == {s["top"], s["twin_b"], s["twin_c"], s["fresh"]}
    assert all(c["tier"] == "?" for c in earlier.values())


@pytest.mark.asyncio
async def test_unrated_deck_is_unplaced(client):
    """A deck the ratings skip (an event's draft deck) keeps its games but has no tier."""
    s = await seed()
    alice, bob = await make_player("Ann"), await make_player("Ben")
    for _ in range(5):
        await Match(players=[MatchPlayer(player_id=str(p.id), player_name=p.name, deck_id=f"draft-{p.id}",
                                         deck_name="Draft Deck") for p in (alice, bob, s["alice"])],
                    winner_player_id=str(alice.id), winner_deck_id=f"draft-{alice.id}", pod_id=str(s["pod"].id),
                    match_date=IN_SEASON).insert()
    rows = (await deck_stats(client, s["alice"]))["commanders"]
    drafts = [c for c in rows if c["deck_id"].startswith("draft-")]
    assert len(drafts) == 3 and all(c["name"] == "Draft Deck" for c in drafts)
    assert all(c["tier"] == "?" and c["pilot"] is None for c in drafts)
    assert next(c for c in drafts if c["deck_id"] == f"draft-{alice.id}")["games"] == 5
