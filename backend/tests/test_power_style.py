"""A player's style from their lists: deck_style's rules, and GET /api/v1/power/style/{player_id}."""
import pytest

from app.models.player import Deck
from app.services.decklists.common import make_card
from app.services.power.style import card_types, creature_count, deck_style
from tests.conftest import auth
from tests.test_power_endpoint import seed, setup  # noqa: F401 (the module's fixture: fakes and a clear cache)


def score(curve=3.0, ramp=8, fast=0, odds=0.0, interaction=10, free=0, draw=5):
    def part(key, count=0, value=None):
        return {"key": key, "count": count, "value": value, "points": 0.0, "cards": []}

    return {"components": [part("combos", 1 if odds else 0, odds), part("fast_mana", fast), part("interaction", interaction),
                           part("free_interaction", free), part("draw_engines", draw), part("ramp", ramp),
                           part("curve", 60, curve)]}


def deck(creatures=20, commander_creature=True):
    cards = [make_card("Commander", 1, "commander")]
    cards[0].type_line = "Legendary Creature — Human" if commander_creature else "Legendary Planeswalker"
    for i in range(creatures):
        c = make_card(f"Creature {i}", 1, "mainboard")
        c.type_line = "Creature — Elf" if i % 2 else "Artifact Creature — Golem // Sorcery"
        cards.append(c)
    spell = make_card("Spell", 1, "mainboard")
    spell.type_line = "Instant // Creature — Faerie"  # an adventure-style back face doesn't count
    land = make_card("Forest", 30, "mainboard")
    land.type_line = "Basic Land — Forest"
    return cards + [spell, land]


def test_creatures_leave_out_the_commander_and_back_faces():
    assert creature_count(deck(creatures=12)) == 12


@pytest.mark.parametrize("cards, parts, word", [
    (deck(20), score(odds=0.12), "combo"),
    (deck(40), score(odds=0.12), "combo"),  # combo comes first
    (deck(20), score(interaction=15, draw=8), "control"),
    (deck(30), score(interaction=15, draw=8), "creatures"),  # 30 creatures isn't control
    (deck(30), score(curve=3.5), "creatures"),
    (deck(30), score(curve=3.6), "midrange"),
    (deck(20), score(ramp=10, curve=3.5), "big_mana"),
    (deck(20), score(ramp=9, curve=4.0), "midrange"),
    (deck(20), score(interaction=14, draw=20), "midrange"),
])
def test_strategy_word(cards, parts, word):
    assert deck_style(cards, parts)["strategy"] == word


def test_speed_and_interaction_are_shares():
    fast = deck_style(deck(), score(curve=2.2, ramp=12, fast=6, odds=1.0))
    slow = deck_style(deck(), score(curve=3.5, ramp=0, fast=0, odds=0.0))
    assert fast["speed"] == pytest.approx(1.0) and slow["speed"] == 0.0
    half = deck_style(deck(), score(curve=2.85, ramp=6, fast=3, odds=0.5))
    assert half["speed"] == pytest.approx(0.5)
    assert deck_style(deck(), score(interaction=20, free=5))["interaction"] == 1.0
    assert deck_style(deck(), score(interaction=30, free=4))["interaction"] == 1.0
    assert deck_style(deck(), score(interaction=0, free=0))["interaction"] == 0.0


async def style(client, player_id, viewer=None):
    r = await client.get(f"/api/v1/power/style/{player_id}", headers=auth(viewer) if viewer else {})
    assert r.status_code == 200, r.text
    return r.json()


@pytest.mark.asyncio
async def test_style_lists_the_players_listed_decks_and_the_pods_spread(client):
    s = await seed()
    alice = await style(client, str(s["alice"].id), s["bob"])
    assert [d["deck_name"] for d in alice["decks"]] == ["Modest", "Strong"]
    for d in alice["decks"]:
        assert 0 <= d["speed"] <= 1 and 0 <= d["interaction"] <= 1
        assert d["strategy"] in ("combo", "control", "creatures", "big_mana", "midrange")
        assert d["bracket"] is not None
    pod = alice["pod"]
    assert pod["decks"] == 4  # Strong, Modest, Hidden, Other; Nolist and Idle have no list
    assert pod["speed"]["min"] <= pod["speed"]["mean"] <= pod["speed"]["max"]
    # Bob's hidden list still counts: only words and shares leave the server
    assert [d["deck_name"] for d in (await style(client, str(s["bob"].id), s["alice"]))["decks"]] == ["Hidden", "Other"]


@pytest.mark.asyncio
async def test_style_without_listed_decks_or_a_viewer(client):
    s = await seed()
    cara = await style(client, str(s["cara"].id), s["alice"])
    assert cara["decks"] == [] and cara["pod"]["decks"] == 4
    # Signed out: the player's own pod
    assert [d["deck_name"] for d in (await style(client, str(s["alice"].id)))["decks"]] == ["Modest", "Strong"]
    unknown = await style(client, "not-an-id")
    assert unknown == {"player_id": "not-an-id", "decks": [], "pod": None, "saltiest": None}


@pytest.mark.asyncio
async def test_a_retired_deck_leaves_the_style(client):
    s = await seed()
    strong = await Deck.get(s["A"])
    await strong.set({Deck.disabled: True})
    from app.services.power import pod_power
    pod_power.clear()
    alice = await style(client, str(s["alice"].id), s["bob"])
    assert [d["deck_name"] for d in alice["decks"]] == ["Modest"]
    assert alice["pod"]["decks"] == 3


@pytest.mark.asyncio
async def test_style_carries_each_lists_score_and_construction_and_the_pods_averages(client):
    s = await seed()
    alice = await style(client, str(s["alice"].id), s["bob"])
    strong = next(d for d in alice["decks"] if d["deck_name"] == "Strong")
    assert 1 <= strong["list"] <= 10
    counts = strong["counts"]
    assert counts["fast_mana"] == 1 and counts["tutors"] == 1 and counts["interaction"] == 1 and counts["draw_engines"] == 1
    assert counts["game_changers"] == 4 and counts["combos"] == 1
    assert counts["curve"] is None or counts["curve"] >= 0
    pod = alice["pod"]
    assert pod["list"]["min"] <= strong["list"] <= pod["list"]["max"]
    # Strong and Modest each run Counterspell; Hidden and Other none
    assert pod["counts"]["interaction"]["mean"] == pytest.approx(0.5)
    assert pod["counts"]["interaction"]["min"] == 0 and pod["counts"]["interaction"]["max"] == 1
    assert pod["counts"]["game_changers"]["mean"] == pytest.approx((4 + 0 + 1 + 0) / 4)


def test_the_99_counts_each_card_once_by_its_first_type():
    cards = deck(creatures=4)  # two plain creatures, two artifact creatures
    extra = [("Sol Ring", "Artifact"), ("Lightning Bolt", "Instant"), ("Rhythm", "Enchantment"), ("Ponder", "Sorcery"),
             ("Jace", "Legendary Planeswalker — Jace"), ("Vault", "Artifact Land"), ("Bard", "Enchantment Creature — Human")]
    for name, line in extra:
        c = make_card(name, 1, "mainboard")
        c.type_line = line
        cards.append(c)
    assert card_types(cards) == {"lands": 31, "creatures": 5, "spells": 3, "artifacts": 1, "enchantments": 1,
                                 "planeswalkers": 1}


@pytest.mark.asyncio
async def test_style_carries_art_types_synergy_salt_and_the_saltiest_card(client):
    s = await seed()
    alice = await style(client, str(s["alice"].id), s["bob"])
    strong = next(d for d in alice["decks"] if d["deck_name"] == "Strong")
    assert strong["commander_image_url"] == "https://img/Strong.jpg"
    assert set(strong["types"]) == {"lands", "creatures", "spells", "artifacts", "enchantments", "planeswalkers"}
    assert strong["salt"] == pytest.approx(2.82 + 1.9, abs=0.05)
    assert strong["synergy"] is None or 0 <= strong["synergy"] <= 1
    assert alice["saltiest"] == {"name": "Rhystic Study", "scryfall_id": None, "salt": 2.82, "decks": 1}
    pod = alice["pod"]
    assert pod["salt"]["max"] >= strong["salt"] and len(pod["salts"]) == pod["decks"]
    assert pod["salts"] == sorted(pod["salts"])
    assert set(pod["types"]) == {"lands", "creatures", "spells", "artifacts", "enchantments", "planeswalkers"}


@pytest.mark.asyncio
async def test_a_hidden_lists_cards_are_never_its_saltiest_for_others(client):
    s = await seed()
    seen = await style(client, str(s["bob"].id), s["alice"])
    assert seen["saltiest"]["name"] == "Rhystic Study"  # from Other; Hidden's secret card is saltier
    own = await style(client, str(s["bob"].id), s["bob"])
    assert own["saltiest"]["salt"] == 3.0  # the owner sees their hidden list's card
