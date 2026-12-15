"""Deck power and the pod's power rankings: GET /api/v1/power/decks/{id} and /power/rankings."""
from datetime import date

import pytest

from app.config import settings
from app.models.decklist import DeckList
from app.models.match import Match, MatchPlayer
from app.models.player import Deck, Player
from app.models.pod import Pod
from app.models.power_data import CardRoles, CardSalt, CommanderSynergy
from app.services.decklists import bracket as bracket_service
from app.services.decklists.common import make_card, normalize_card_name
from app.services.power import combo_odds, commander_synergy, pod_power
from app.services.power.ratings import POINTS_PER_POWER
from tests.conftest import auth, make_player

TODAY = date(2026, 12, 8)  # Season 1
IN_SEASON = date(2026, 11, 10)
EARLIER = date(2026, 9, 10)  # Founder's Season
SECRET = "Zzyzx, Hidden Sentinel"
# EDHREC's commander pages: Strong Commander's lists two of its spells; no other commander has one
PAGES = {"strong-commander": {"container": {"json_dict": {"cardlists": [{"cardviews": [
    {"name": "Thassa's Oracle", "synergy": 0.6}, {"name": "Demonic Consultation", "synergy": 0.5},
    {"name": "Strong Commander", "synergy": 0.9}]}]}}}}


@pytest.fixture(autouse=True)
def setup(monkeypatch):
    monkeypatch.setattr(settings, "season_today_override", TODAY)
    monkeypatch.setattr(settings, "edhrec_card_salt", True)
    calls: list[list[str]] = []

    async def fake_spellbook(cards, client):
        names = {c.name for c in cards}
        calls.append(sorted(names))
        if "Thassa's Oracle" in names:
            return {"bracketTag": "R", "cards": [], "combos": [{
                "relevant": True, "definitelyTwoCard": True, "speed": 5,
                "combo": {"uses": [{"card": {"name": "Thassa's Oracle"}}, {"card": {"name": "Demonic Consultation"}}],
                          "produces": [{"feature": {"name": "Win the game"}}], "salt": 2.4, "saltVoteCount": 20,
                          "bracketTag": "R"}}]}
        return {"bracketTag": "C", "cards": [], "combos": []}

    monkeypatch.setattr(bracket_service, "fetch_spellbook", fake_spellbook)

    async def fake_edhrec(slug, client):
        return PAGES.get(slug)

    monkeypatch.setattr(commander_synergy, "fetch_page", fake_edhrec)
    pod_power.clear()
    yield calls
    pod_power.clear()


def card(name, oracle_id=None, board="mainboard", **kw):
    c = make_card(name, 1, board)
    c.oracle_id = oracle_id or f"oid-{name}"
    for k, v in kw.items():
        setattr(c, k, v)
    return c


STRONG = [card("Strong Commander", board="commander"), card("Thassa's Oracle"), card("Demonic Consultation"),
          card("Rhystic Study"), card("Smothering Tithe"), card("Mana Vault"), card("Demonic Tutor"),
          card("Counterspell")] + [card(f"GC {i}", game_changer=True) for i in range(4)]
MODEST = [card("Modest Commander", board="commander"), card("Cultivate"), card("Counterspell")]
HIDDEN = [card("Hidden Commander", board="commander"), card(SECRET, game_changer=True), card("Demonic Tutor")]
OTHER = [card("Other Commander", board="commander"), card("Rhystic Study")]


async def add_list(deck: Deck, cards, visibility="shown") -> DeckList:
    return await DeckList(deck_id=str(deck.id), player_id=deck.player_id, source="moxfield",
                          url=f"https://moxfield.com/decks/{deck.id}", source_deck_id=str(deck.id),
                          visibility=visibility, cards=[c.model_copy() for c in cards]).insert()


async def add_game(pod: Pod, seats: list[tuple[Player, str]], winner: str, d: date = IN_SEASON) -> None:
    owner = {deck_id: p for p, deck_id in seats}
    await Match(
        players=[MatchPlayer(player_id=str(p.id), player_name=p.name, deck_id=deck_id, deck_name=deck_id,
                             is_winner=deck_id == winner) for p, deck_id in seats],
        winner_player_id=str(owner[winner].id), winner_deck_id=winner, pod_id=str(pod.id), match_date=d,
    ).insert()


async def seed() -> dict:
    alice, bob, cara, dan = [await make_player(n) for n in ("Alice", "Bob", "Cara", "Dan")]
    pod = await Pod(name="Pod", creator_id=str(alice.id), admin_ids=[str(alice.id)],
                    member_ids=[str(p.id) for p in (alice, bob, cara, dan)]).insert()
    for p in (alice, bob, cara, dan):
        await p.set({Player.current_pod_id: str(pod.id), Player.pod_ids: [str(pod.id)]})

    async def deck(name, owner):
        return await Deck(name=name, player_id=str(owner.id), commander=f"{name} Commander",
                          commander_image_url=f"https://img/{name}.jpg").insert()

    a, b = await deck("Strong", alice), await deck("Modest", alice)
    c, d = await deck("Hidden", bob), await deck("Other", bob)
    e, f = await deck("Nolist", cara), await deck("Idle", dan)
    await add_list(a, STRONG)
    await add_list(b, MODEST)
    await add_list(c, HIDDEN, "hidden")
    await add_list(d, OTHER)

    roles = {"oid-Demonic Tutor": ["tutor"], "oid-Counterspell": ["interaction"],
             "oid-Rhystic Study": ["draw_engine"], "oid-Cultivate": ["ramp"], "oid-Smothering Tithe": ["ramp"]}
    for oid, r in roles.items():
        await CardRoles(oracle_id=oid, roles=r).insert()
    for name, salt in (("Rhystic Study", 2.82), ("Smothering Tithe", 1.9), (SECRET, 3.0), ("Sol Ring", 1.5)):
        await CardSalt(name_key=normalize_card_name(name), salt=salt).insert()

    A, B, C, D, E = (str(x.id) for x in (a, b, c, d, e))
    games = [
        ([(alice, A), (bob, C), (cara, E)], A), ([(alice, A), (bob, D), (cara, E)], A),
        ([(alice, A), (bob, C), (cara, E)], C), ([(alice, A), (bob, D), (cara, E)], A),
        ([(alice, A), (bob, C), (cara, E)], E), ([(alice, A), (bob, D), (cara, E)], D),
        ([(alice, A), (bob, C), (cara, E)], A), ([(alice, A), (bob, D), (cara, E)], A),
        ([(alice, A), (bob, C), (cara, E)], C), ([(alice, A), (bob, D), (cara, E)], E),
    ]
    for seats, winner in games:
        await add_game(pod, seats, winner)
    await add_game(pod, [(alice, B), (bob, D), (cara, E)], B, EARLIER)
    await add_game(pod, [(alice, A), (bob, D), (cara, "draft-xyz")], "draft-xyz")  # skipped
    return {"alice": alice, "bob": bob, "cara": cara, "dan": dan, "pod": pod,
            "A": A, "B": B, "C": C, "D": D, "E": E, "F": str(f.id)}


async def power(client, deck_id, viewer=None):
    headers = auth(viewer) if viewer else {}
    r = await client.get(f"/api/v1/power/decks/{deck_id}", headers=headers)
    assert r.status_code == 200, r.text
    return r.json()


async def rankings(client, viewer, season="all"):
    headers = auth(viewer) if viewer else {}
    r = await client.get("/api/v1/power/rankings", params={"season": season}, headers=headers)
    assert r.status_code == 200, r.text
    return r.json()


@pytest.mark.asyncio
async def test_power_for_deck_with_list_and_games(client):
    s = await seed()
    p = await power(client, s["A"], s["cara"])
    assert p["power"] is not None and p["list"] is not None and p["results"] is not None
    assert p["games"] == 10 and p["wins"] == 5
    assert 0 < p["expected_wins"] < 10
    assert p["vs_meta"] == pytest.approx((p["wins"] - p["expected_wins"]) / p["games"], abs=0.01)
    assert p["vs_meta"] > 0  # five wins in ten, where an average deck wins about a third
    assert p["performance"] in ("over", "even")
    assert p["rank"] == 1
    assert p["card_count"] == 12
    # Ranked: the four listed decks plus the no-list deck with games; the idle deck isn't.
    assert p["ranked_of"] == 5 and len(p["pod"]) == 5
    assert {d["deck_id"] for d in p["pod"]} == {s["A"], s["B"], s["C"], s["D"], s["E"]}
    assert [c["key"] for c in p["components"]] == [
        "combos", "fast_mana", "tutors", "interaction", "free_interaction", "draw_engines", "ramp"]
    assert next(c for c in p["components"] if c["key"] == "fast_mana")["cards"] == ["Mana Vault"]
    opponents = {o["deck_id"]: o for o in p["opponents"]}
    assert opponents[s["E"]]["games"] == 10 and opponents[s["E"]]["wins"] == 5 and opponents[s["E"]]["their_wins"] == 2
    assert opponents[s["C"]]["deck_name"] == "Hidden" and opponents[s["C"]]["player_name"] == "Bob"
    assert opponents[s["C"]]["commander_image_url"] == "https://img/Hidden.jpg"
    assert [o["games"] for o in p["opponents"]] == sorted((o["games"] for o in p["opponents"]), reverse=True)
    for o in p["opponents"]:
        assert len(o["results"]) == o["games"]
        assert o["results"].count("win") == o["wins"] and o["results"].count("loss") == o["their_wins"]
    # Against E: A won, A won, C won, A won, E won
    assert opponents[s["E"]]["results"][:5] == ["win", "win", "other", "win", "loss"]
    assert p["cards_hidden"] is False
    precons = p["precons"]
    assert precons["low"] <= precons["median"] <= precons["high"]
    assert precons["scores"] == sorted(precons["scores"]) and len(precons["scores"]) >= 80
    assert 0 <= precons["beats"] <= 100
    assert precons["counts"]["interaction"] > 0 and "curve" in precons["counts"]


@pytest.mark.asyncio
async def test_hidden_list_blanks_names_keeps_counts(client):
    s = await seed()
    theirs = await power(client, s["C"], s["alice"])
    mine = await power(client, s["C"], s["bob"])
    assert theirs["cards_hidden"] is True and mine["cards_hidden"] is False
    assert all(c["cards"] == [] for c in theirs["components"])
    assert theirs["salt"] is None
    assert [c["count"] for c in theirs["components"]] == [c["count"] for c in mine["components"]]
    assert next(c for c in mine["components"] if c["key"] == "tutors")["cards"] == ["Demonic Tutor"]
    assert SECRET not in str(theirs)
    assert mine["salt"]["items"][0]["cards"] == [SECRET]


@pytest.mark.asyncio
async def test_salt_merges_combos_and_cards(client):
    s = await seed()
    salt = (await power(client, s["A"], s["alice"]))["salt"]
    assert salt["top"] == 2.82
    assert [(i["kind"], i["salt"]) for i in salt["items"]] == [("card", 2.82), ("combo", 2.4), ("card", 1.9)]
    assert salt["items"][1]["cards"] == ["Thassa's Oracle", "Demonic Consultation"]
    assert len(salt["items"]) <= 5


@pytest.mark.asyncio
async def test_salt_off_lists_combos_only(client, monkeypatch):
    s = await seed()
    monkeypatch.setattr(settings, "edhrec_card_salt", False)
    salt = (await power(client, s["A"], s["alice"]))["salt"]
    assert [i["kind"] for i in salt["items"]] == ["combo"]
    assert salt["top"] == 2.4
    assert salt["total"] is None and salt["rank"] is None and salt["pod"] == []
    assert (await power(client, s["D"], s["alice"]))["salt"] is None


@pytest.mark.asyncio
async def test_no_pod_viewer_gets_list_only(client):
    s = await seed()
    p = await power(client, s["A"])
    assert p["rank"] is None and p["pod"] == [] and p["opponents"] == []
    assert p["power"] == p["list"] and p["results"] is None and p["expected_wins"] is None
    assert p["vs_meta"] is None and p["performance"] is None
    assert p["games"] == 0
    assert (await rankings(client, None))["decks"] == []
    loner = await make_player("Loner")
    assert (await rankings(client, loner))["decks"] == []


@pytest.mark.asyncio
async def test_deck_outside_pod_is_not_ranked(client):
    s = await seed()
    olive = await make_player("Olive")
    other_pod = await Pod(name="Elsewhere", creator_id=str(olive.id), admin_ids=[str(olive.id)],
                          member_ids=[str(olive.id)]).insert()
    await olive.set({Player.current_pod_id: str(other_pod.id)})
    outside = await Deck(name="Outside", player_id=str(olive.id), commander="Outside Commander").insert()
    await add_list(outside, MODEST)
    p = await power(client, str(outside.id), s["alice"])
    assert p["rank"] is None and p["opponents"] == []
    assert p["power"] == p["list"] and p["list"] is not None
    assert all(d["deck_id"] != str(outside.id) for d in (await rankings(client, s["alice"]))["decks"])


@pytest.mark.asyncio
async def test_no_list_no_games_power_null(client):
    s = await seed()
    p = await power(client, s["F"], s["dan"])
    assert p["power"] is None and p["list"] is None and p["results"] is None
    assert p["games"] == 0 and p["rank"] is None and p["card_count"] is None
    assert p["components"] == [] and p["salt"] is None and p["opponents"] == []
    assert p["average_mana_value"] is None
    nolist = await power(client, s["E"], s["dan"])
    assert nolist["list"] is None and nolist["power"] is not None and nolist["rank"] is not None


@pytest.mark.asyncio
async def test_spellbook_down_still_scores(client, monkeypatch):
    async def down(cards, client):
        return None

    monkeypatch.setattr(bracket_service, "fetch_spellbook", down)
    s = await seed()
    p = await power(client, s["A"], s["alice"])
    assert p["list"] is not None and p["power"] is not None
    assert [i["kind"] for i in p["salt"]["items"]] == ["card", "card"]


@pytest.mark.asyncio
async def test_rankings_season_scope(client):
    s = await seed()
    every = await rankings(client, s["alice"], "all")
    current = await rankings(client, s["alice"], "current")
    assert every["current_season"] == {"number": 1, "label": "Season 1"}
    assert s["B"] in [d["deck_id"] for d in every["decks"]]
    assert s["B"] not in [d["deck_id"] for d in current["decks"]]
    assert [d["power"] for d in every["decks"]] == sorted((d["power"] for d in every["decks"]), reverse=True)
    top = every["decks"][0]
    assert top["deck_id"] == s["A"] and top["bracket"] == 4 and top["player_name"] == "Alice"
    assert top["deck_name"] == "Strong" and top["commander"] == "Strong Commander"
    assert next(d for d in every["decks"] if d["deck_id"] == s["E"])["bracket"] is None


@pytest.mark.asyncio
async def test_match_create_clears_cache(client):
    s = await seed()
    before = await power(client, s["D"], s["bob"])
    for _ in range(3):
        r = await client.post("/api/matches/", headers=auth(s["bob"]), json={
            "player_deck_pairs": [{"player_id": str(s["bob"].id), "deck_id": s["D"]},
                                  {"player_id": str(s["alice"].id), "deck_id": s["A"]},
                                  {"player_id": str(s["cara"].id), "deck_id": s["E"]}],
            "winner_player_id": str(s["bob"].id), "winner_deck_id": s["D"], "match_date": TODAY.isoformat()})
        assert r.status_code == 201, r.text
    after = await power(client, s["D"], s["bob"])
    assert after["games"] == before["games"] + 3
    assert after["power"] > before["power"]


@pytest.mark.asyncio
async def test_unknown_deck_is_404(client):
    s = await seed()
    for deck_id in ("0123456789abcdef01234567", "not-an-id"):
        r = await client.get(f"/api/v1/power/decks/{deck_id}", headers=auth(s["alice"]))
        assert r.status_code == 404


@pytest.mark.asyncio
async def test_deck_and_list_changes_clear_cache(client):
    from app.services.decklists import sync

    s = await seed()
    every = await rankings(client, s["alice"])
    assert "Renamed" not in [d["deck_name"] for d in every["decks"]]
    r = await client.put(f"/api/decks/{s['A']}", headers=auth(s["alice"]),
                         json={"name": "Renamed", "commander": "Strong Commander"})
    assert r.status_code == 200, r.text
    assert "Renamed" in [d["deck_name"] for d in (await rankings(client, s["alice"]))["decks"]]

    def bracket_of_b(r):
        return next(d for d in r["decks"] if d["deck_id"] == s["B"])["bracket"]

    assert bracket_of_b(await rankings(client, s["alice"])) == 2
    await sync.delete_for_deck(s["B"])
    assert bracket_of_b(await rankings(client, s["alice"])) is None


@pytest.mark.asyncio
async def test_scheduler_clears_cache_when_data_changes(monkeypatch):
    from app.services.decklists import scheduler

    async def nothing():
        return 0

    async def changed():
        return True

    async def unchanged():
        return False

    monkeypatch.setattr(scheduler, "refresh_due", nothing)
    monkeypatch.setattr(scheduler, "refresh_stale_brackets", nothing)
    monkeypatch.setattr(scheduler, "refresh_salt_if_due", unchanged)
    monkeypatch.setattr(scheduler, "refresh_roles_if_due", unchanged)
    monkeypatch.setattr(scheduler, "refresh_synergy_if_due", unchanged)
    monkeypatch.setattr(scheduler, "refresh_stale_combo_odds", nothing)
    pod_power._cache[("pod", "all")] = "entry"
    await scheduler.wake()
    assert ("pod", "all") in pod_power._cache

    monkeypatch.setattr(scheduler, "refresh_roles_if_due", changed)
    await scheduler.wake()
    assert pod_power._cache == {}

    monkeypatch.setattr(scheduler, "refresh_roles_if_due", unchanged)
    monkeypatch.setattr(scheduler, "refresh_synergy_if_due", changed)
    pod_power._cache[("pod", "all")] = "entry"
    await scheduler.wake()
    assert pod_power._cache == {}

    async def one():
        return 1

    monkeypatch.setattr(scheduler, "refresh_synergy_if_due", unchanged)
    monkeypatch.setattr(scheduler, "refresh_stale_combo_odds", one)
    pod_power._cache[("pod", "all")] = "entry"
    await scheduler.wake()
    assert pod_power._cache == {}


@pytest.mark.asyncio
async def test_list_change_reaches_power_before_the_bracket_is_opened(client):
    s = await seed()
    D = s["D"]
    r = await client.get(f"/api/v1/decks/{D}/decklist/bracket", headers=auth(s["bob"]))
    assert r.status_code == 200, r.text
    before = await power(client, D, s["bob"])

    def bracket_of_d(r):
        return next(d for d in r["decks"] if d["deck_id"] == D)["bracket"]

    assert bracket_of_d(await rankings(client, s["bob"])) == 3  # Rhystic Study, a Game Changer: Clash
    # The owner's list changes (as a refresh saves it): new cards, a new version, the cache cleared
    dl = await DeckList.find_one(DeckList.deck_id == D)
    await dl.set({DeckList.cards: [c.model_copy() for c in dl.cards] + [card("Thassa's Oracle", mana_value=2), card("Demonic Consultation", mana_value=1)],
                  DeckList.version: dl.version + 1})
    pod_power.clear()

    after = await power(client, D, s["bob"])

    def combos_of(p):
        return next(c for c in p["components"] if c["key"] == "combos")["count"]

    # The new combo reaches power at once (twelve cards and no lands: never online, so odds of 0)
    assert combos_of(before) == 0 and combos_of(after) == 1
    assert bracket_of_d(await rankings(client, s["bob"])) == 4


@pytest.mark.asyncio
async def test_clear_during_a_build_is_not_lost(client, monkeypatch):
    s = await seed()
    real = pod_power.fetch_pod_matches
    once = []

    async def matches_then_a_new_game(pod_id, scope):
        found = await real(pod_id, scope)
        if not once:  # a game is saved while this build is still running
            once.append(True)
            await add_game(s["pod"], [(s["alice"], s["A"]), (s["bob"], s["D"]), (s["cara"], s["E"])], s["D"], TODAY)
            pod_power.clear()
        return found

    monkeypatch.setattr(pod_power, "fetch_pod_matches", matches_then_a_new_game)
    first = await power(client, s["D"], s["bob"])
    again = await power(client, s["D"], s["bob"])
    assert again["games"] == first["games"] + 1


@pytest.mark.asyncio
async def test_deck_of_a_departed_member_keeps_its_games(client):
    s = await seed()
    await s["pod"].set({Pod.member_ids: [m for m in s["pod"].member_ids if m != str(s["cara"].id)]})
    faced = next(o for o in (await power(client, s["A"], s["alice"]))["opponents"] if o["deck_id"] == s["E"])
    e = await power(client, s["E"], s["alice"])
    assert faced["games"] == 10 and e["games"] == 11  # ten against A, one earlier with B
    assert e["power"] is not None and e["results"] is not None and e["expected_wins"] is not None
    assert e["rank"] is None
    assert {o["deck_id"] for o in e["opponents"]} >= {s["A"], s["C"], s["D"]}
    assert e["pod"] and all(d["deck_id"] != s["E"] for d in e["pod"])


@pytest.mark.asyncio
async def test_renaming_a_player_reaches_the_rankings(client):
    s = await seed()
    names = {d["player_name"] for d in (await rankings(client, s["alice"]))["decks"]}
    assert "Alicia" not in names and "Roberto" not in names
    r = await client.put("/api/v1/auth/profile", headers=auth(s["alice"]), json={"name": "Alicia"})
    assert r.status_code == 200, r.text
    assert "Alicia" in {d["player_name"] for d in (await rankings(client, s["alice"]))["decks"]}
    bob = await Player.get(s["bob"].id)
    r = await client.put(f"/api/v1/players/{bob.id}", headers=auth(bob),
                         json={**bob.model_dump(mode="json", exclude={"id", "revision_id"}), "name": "Roberto"})
    assert r.status_code == 200, r.text
    assert "Roberto" in {d["player_name"] for d in (await rankings(client, s["alice"]))["decks"]}


@pytest.mark.asyncio
async def test_signed_in_viewer_without_a_pod_gets_list_only(client):
    s = await seed()
    loner = await make_player("Loner")
    p = await power(client, s["A"], loner)
    assert p["rank"] is None and p["pod"] == [] and p["opponents"] == []
    assert p["power"] == p["list"] and p["list"] is not None and p["games"] == 0


@pytest.mark.asyncio
async def test_deck_power_gives_the_lists_average_mana_value(client):
    s = await seed()
    listed = await DeckList.find_one(DeckList.deck_id == s["A"])
    costs = {"Thassa's Oracle": 2, "Demonic Consultation": 1, "Rhystic Study": 3, "Smothering Tithe": 4}
    for c in listed.cards:
        c.mana_value = costs.get(c.name, 0) if c.board != "commander" else 6
    await listed.save()
    pod_power.clear()
    p = await power(client, s["A"], s["cara"])
    assert p["average_mana_value"] == pytest.approx(10 / 11, abs=0.01)  # eleven spells, the commander left out


@pytest.mark.asyncio
async def test_salt_sum_ranks_the_pods_lists(client):
    s = await seed()
    salt = (await power(client, s["A"], s["alice"]))["salt"]
    # Every card's salt added up: Rhystic Study 2.82 + Smothering Tithe 1.9; combos stay out
    assert salt["total"] == 4.7
    assert salt["rank"] == 1 and salt["ranked_of"] == 4
    # Every list in the pod, the hidden one and the one with no salt included
    assert {d["deck_id"]: d["salt"] for d in salt["pod"]} == {s["A"]: 4.7, s["C"]: 3.0, s["D"]: 2.8, s["B"]: 0.0}
    assert {d["deck_id"]: d["player_id"] for d in salt["pod"]}[s["C"]] == str(s["bob"].id)
    other = (await power(client, s["D"], s["alice"]))["salt"]
    assert other["total"] == 2.8 and other["rank"] == 3


@pytest.mark.asyncio
async def test_salt_sum_counts_copies_and_the_played_cards_only(client):
    s = await seed()
    listed = await DeckList.find_one(DeckList.deck_id == s["D"])
    listed.cards[1].quantity = 2  # two Rhystic Study
    listed.cards.append(card("Smothering Tithe", board="maybeboard"))
    await listed.save()
    pod_power.clear()
    assert (await power(client, s["D"], s["bob"]))["salt"]["total"] == 5.6


@pytest.mark.asyncio
async def test_salt_outside_a_pod_has_a_total_and_no_rank(client):
    s = await seed()
    salt = (await power(client, s["A"]))["salt"]
    assert salt["total"] == 4.7 and salt["rank"] is None and salt["ranked_of"] == 0 and salt["pod"] == []


@pytest.mark.asyncio
async def test_precons_mark_every_deck_and_the_rankings(client):
    s = await seed()
    strong = (await power(client, s["A"], s["alice"]))["precons"]
    modest = (await power(client, s["B"], s["alice"]))["precons"]
    assert strong["beats"] > modest["beats"]
    nolist = (await power(client, s["E"], s["alice"]))["precons"]
    assert nolist["beats"] is None and nolist["median"] == strong["median"]
    mark = (await rankings(client, s["alice"]))["precons"]
    assert mark == {"median": strong["median"], "low": strong["low"], "high": strong["high"]}


@pytest.mark.asyncio
async def test_synergy_and_mana_base_travel_with_the_list(client):
    s = await seed()
    p = await power(client, s["A"], s["alice"])
    # Eleven spells: Thassa's Oracle +60%, Demonic Consultation +50%, nine unknown at 0; a tenth of
    # eleven rounds down to one left out at each end (one 0 and the +60%)
    assert p["synergy"] == pytest.approx(0.5 / 9, abs=0.001)
    assert p["mana_base"] is None  # no lands in the list
    assert (await power(client, s["B"], s["alice"]))["synergy"] is None  # EDHREC has no page for it
    assert (await CommanderSynergy.find_one(CommanderSynergy.slug == "modest-commander")).found is False


@pytest.mark.asyncio
async def test_mana_base_from_the_list(client):
    s = await seed()
    listed = await DeckList.find_one(DeckList.deck_id == s["B"])
    for c in listed.cards:
        c.mana_cost, c.mana_value = ("{2}{G}", 3) if c.board != "commander" else ("{4}{G}", 5)
    listed.cards.append(card("Forest", type_line="Basic Land — Forest", produced_mana=["G"]))
    listed.cards[-1].quantity = 30
    listed.cards.append(card("Gate", type_line="Land", produced_mana=["G"], oracle_text="This land enters tapped."))
    listed.cards[-1].quantity = 10
    await listed.save()
    pod_power.clear()
    mana = (await power(client, s["B"], s["alice"]))["mana_base"]
    # 40 lands where Karsten wants 31.42 + 3.13 × 3 = 40.8; 30 of 40 untapped (75%); every spell castable
    assert mana == {"score": pytest.approx(10 * (0.4 + 0.4 + 0.2 * (0.75 - 0.4) / 0.48), abs=0.06),
                    "lands": 40.0, "recommended_lands": 40.8, "untapped": 0.75, "sources": 1.0}


@pytest.mark.asyncio
async def test_synergy_off_leaves_it_out(client, monkeypatch):
    s = await seed()
    monkeypatch.setattr(settings, "edhrec_card_salt", False)

    async def no_edhrec(slug, client):
        pytest.fail("EDHREC was asked with the setting off")

    monkeypatch.setattr(commander_synergy, "fetch_page", no_edhrec)
    assert (await power(client, s["A"], s["alice"]))["synergy"] is None


@pytest.mark.asyncio
async def test_combo_odds_travel_on_the_combos_component(client):
    s = await seed()
    p = await power(client, s["A"], s["alice"])
    combos = next(c for c in p["components"] if c["key"] == "combos")
    # Thassa's Oracle and Demonic Consultation with one tutor in a list of twelve cards: no lands,
    # so never castable; the count still comes from the bracket
    assert combos["count"] == 1 and combos["combo_odds"] == 0 and combos["cards"] == []
    assert all(c["combo_odds"] is None for c in p["components"] if c["key"] != "combos")
    listed = await DeckList.find_one(DeckList.deck_id == s["A"])
    assert listed.combo_odds == 0 and listed.combo_odds_key == combo_odds.odds_key(listed)
    modest = next(c for c in (await power(client, s["B"], s["alice"]))["components"] if c["key"] == "combos")
    assert modest["count"] == 0 and modest["combo_odds"] == 0


@pytest.mark.asyncio
async def test_a_rebuild_with_stored_odds_never_simulates(client, monkeypatch):
    s = await seed()
    first = await rankings(client, s["alice"])  # works out and stores every list's odds once
    for dl in await DeckList.find_all().to_list():
        assert combo_odds.is_current(dl)

    def no_simulation(*args, **kw):
        pytest.fail("the combo simulation ran for a list with current odds")

    monkeypatch.setattr(combo_odds, "simulate", no_simulation)
    pod_power.clear()
    assert await rankings(client, s["alice"]) == first
    pod_power.clear()
    await power(client, s["A"], s["alice"])
    await power(client, s["A"])  # outside the pod: scored on its own


@pytest.mark.asyncio
async def test_history_replays_the_composite_power_game_by_game(client):
    s = await seed()
    p = await power(client, s["A"], s["cara"])
    history = p["history"]
    assert history["start"] == p["list"]
    assert len(history["games"]) == p["games"] == 10
    assert history["games"][-1]["power"] == p["power"]
    assert [g["won"] for g in history["games"]].count(True) == p["wins"]
    assert all(g["date"] == "2026-11-10" for g in history["games"])
    # The first game was a win, so the power went up from the list score
    assert history["games"][0]["won"] is True and history["games"][0]["power"] > history["start"]


@pytest.mark.asyncio
async def test_history_without_a_list_starts_from_the_pods_average_and_without_games_is_null(client):
    s = await seed()
    nolist = await power(client, s["E"], s["dan"])
    assert nolist["history"]["games"][-1]["power"] == nolist["power"]
    assert 1 <= nolist["history"]["start"] <= 10
    assert (await power(client, s["F"], s["dan"]))["history"] is None
    # A list alone: no games, no history
    alone = await power(client, s["A"], None)
    assert alone["games"] == 0 and alone["history"] is None


def by_deck(result) -> dict:
    return {d["deck_id"]: d for d in result["decks"]}


@pytest.mark.asyncio
async def test_move_is_power_now_minus_before_the_last_game_night(client):
    s = await seed()
    before = by_deck(await rankings(client, s["alice"]))
    await add_game(s["pod"], [(s["alice"], s["A"]), (s["bob"], s["D"]), (s["cara"], s["E"])], s["D"], TODAY)
    await add_game(s["pod"], [(s["alice"], s["A"]), (s["bob"], s["D"]), (s["cara"], s["E"])], s["D"], TODAY)
    pod_power.clear()
    after = by_deck(await rankings(client, s["alice"]))
    for deck in (s["A"], s["D"], s["E"]):
        moved = round(after[deck]["power"] - before[deck]["power"], 1)
        assert after[deck]["move"] == (moved or None)
    assert after[s["D"]]["move"] > 0 and after[s["A"]]["move"] < 0
    # Decks that sat the night out held
    assert after[s["B"]]["move"] is None and after[s["C"]]["move"] is None


@pytest.mark.asyncio
async def test_move_replays_every_game_before_the_last_night(client):
    s = await seed()
    every = by_deck(await rankings(client, s["alice"]))
    # The last night is the seed's in-season day: before it only the earlier game counts, and a deck with a
    # list and no games then stood at its list score
    pod_power.clear()
    a = await power(client, s["A"], s["alice"])
    assert every[s["A"]]["move"] == round(every[s["A"]]["power"] - a["list"], 1)


@pytest.mark.asyncio
async def test_move_in_a_season_leaves_a_deck_new_to_the_season_without_one(client):
    s = await seed()
    await add_game(s["pod"], [(s["alice"], s["B"]), (s["bob"], s["D"]), (s["cara"], s["E"])], s["B"], TODAY)
    pod_power.clear()
    current = by_deck(await rankings(client, s["alice"], "current"))
    # Modest's only other game was last season: it wasn't in this season's rankings before the night
    assert s["B"] in current and current[s["B"]]["move"] is None
    assert current[s["D"]]["move"] is not None


@pytest.mark.asyncio
async def test_no_games_no_moves(client):
    s = await seed()
    await Match.find_all().delete()
    pod_power.clear()
    assert all(d["move"] is None for d in (await rankings(client, s["alice"]))["decks"])



@pytest.mark.asyncio
async def test_pilot_is_the_owners_skill_in_the_pods_games(client):
    s = await seed()
    entry = await pod_power._entry(str(s["pod"].id), pod_power.ALL_TIME)
    for deck, owner in (("A", "alice"), ("B", "alice"), ("C", "bob"), ("E", "cara")):
        p = await power(client, s[deck], s["dan"])
        assert p["pilot"] == round(entry.players[str(s[owner].id)].mu / POINTS_PER_POWER, 1)
    # Alice wins the most and Cara the least (Alice's Strong list takes much of the credit for her wins)
    alice, cara = (await power(client, s["A"], s["bob"]))["pilot"], (await power(client, s["E"], s["bob"]))["pilot"]
    assert alice > cara and cara < 0


@pytest.mark.asyncio
async def test_pilot_is_null_without_the_owners_games_or_outside_the_pod(client):
    s = await seed()
    # Dan has never played a rated game
    assert (await power(client, s["F"], s["alice"]))["pilot"] is None
    # Outside the pod the games aren't seen
    assert (await power(client, s["A"]))["pilot"] is None
    stranger = await make_player("Stranger")
    assert (await power(client, s["A"], stranger))["pilot"] is None
    # A game with a draft seat and only two decks is not rated
    await Match.find_all().delete()
    await add_game(s["pod"], [(s["alice"], s["A"]), (s["bob"], s["D"]), (s["cara"], "draft-1")], s["A"])
    pod_power.clear()
    assert (await power(client, s["A"], s["bob"]))["pilot"] is None
