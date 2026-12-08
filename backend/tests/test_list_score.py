"""The list score: what the list says about power, before any game is played."""
import pytest

from app.models.decklist import DeckCard
from app.services.decklists.common import make_card
from app.services.power.list_score import FAST_MANA, list_score

FAST_NAMES = sorted(FAST_MANA)


def _card(name: str, oracle_id: str | None = None, board: str = "mainboard", qty: int = 1, **kw) -> DeckCard:
    c = make_card(name, qty, board)
    c.oracle_id = oracle_id
    for k, v in kw.items():
        setattr(c, k, v)
    return c


def deck(gc=0, fast=0, tutors=0, interaction=0, free=0, draw=0, ramp=0, combos=()):
    """A 100-card list (commander + 99) with the given counts, its roles and its bracket."""
    cards = [_card("Commander", "oid-commander", "commander")]
    roles: dict[str, set[str]] = {}

    def add(prefix, n, role=None, **kw):
        for i in range(n):
            oid = f"oid-{prefix}-{i}"
            cards.append(_card(f"{prefix} {i}", oid, **kw))
            if role:
                roles[oid] = {role}

    add("gc", gc, game_changer=True)
    for name in FAST_NAMES[:fast]:
        cards.append(_card(name, f"oid-{name}"))
    add("tutor", tutors, "tutor")
    add("interaction", interaction, "interaction")
    add("free", free, "free_interaction")
    add("draw", draw, "draw_engine")
    add("ramp", ramp, "ramp")
    filler = 100 - len(cards)
    if filler > 0:
        cards.append(_card("Forest", "oid-forest", qty=filler, type_line="Basic Land — Forest"))
    bracket = {"bracket": 2, "combos": [dict(c) for c in combos], "game_changers": []}
    return cards, roles, bracket


def combo(speed=3, two_card=True):
    return {"cards": ["A", "B"], "two_card": two_card, "speed": speed}


def component(result, key):
    return next(c for c in result["components"] if c["key"] == key)


def test_precon_band():
    result = list_score(*deck(tutors=1, interaction=8, draw=3, ramp=10))
    assert 3.5 <= result["score"] <= 4.5


def test_upgraded_b3_band():
    result = list_score(*deck(gc=2, fast=1, tutors=3, interaction=12, draw=5, ramp=12, combos=[combo(3)]))
    assert 5.5 <= result["score"] <= 6.5


def test_optimized_b4_band():
    result = list_score(*deck(gc=6, fast=3, tutors=6, free=3, interaction=15, draw=6, ramp=14, combos=[combo(4)]))
    assert 7.5 <= result["score"] <= 8.5


def test_cedh_band():
    result = list_score(*deck(gc=12, fast=8, tutors=10, free=6, interaction=18, draw=6, ramp=18, combos=[combo(5)]))
    assert result["score"] >= 9.5


def test_score_never_passes_ten():
    result = list_score(*deck(gc=20, fast=10, tutors=20, free=10, interaction=20, draw=10, ramp=20, combos=[combo(5)]))
    assert result["score"] == 10.0


def test_components_in_order_with_counts_points_and_cards():
    result = list_score(*deck(gc=2, tutors=1, combos=[combo(3), combo(5, two_card=False)]))
    assert [c["key"] for c in result["components"]] == [
        "game_changers", "combos", "fast_mana", "tutors", "interaction", "free_interaction", "draw_engines", "ramp"]
    assert component(result, "game_changers")["cards"] == ["gc 0", "gc 1"]
    assert component(result, "combos")["count"] == 2 and component(result, "combos")["cards"] == []
    assert component(result, "combos")["points"] == pytest.approx(1.25 * 5 / 5 * 0.8)
    assert component(result, "tutors")["points"] == pytest.approx(0.75 / 8)
    assert result["card_count"] == 100


def test_sol_ring_is_not_fast_mana():
    assert "Sol Ring" not in FAST_MANA
    cards = [_card("Commander", "oid-c", "commander"), _card("Sol Ring", "oid-sol-ring")]
    result = list_score(cards, {"oid-sol-ring": {"ramp"}}, None)
    assert component(result, "fast_mana")["count"] == 0
    assert component(result, "ramp")["count"] == 1


def test_fast_mana_counts_as_ramp():
    cards = [_card("Commander", "oid-c", "commander"), _card("Mana Vault", "oid-vault")]
    result = list_score(cards, {}, None)
    assert component(result, "fast_mana")["cards"] == ["Mana Vault"]
    assert component(result, "ramp")["count"] == 1


def test_untagged_card_falls_back_to_tutor_text():
    text = "Search your library for a card, put that card into your hand, then shuffle."
    cards = [_card("New Tutor", None, oracle_text=text), _card("Tagged Not Tutor", "oid-x", oracle_text=text)]
    result = list_score(cards, {"oid-x": {"ramp"}}, None)
    assert component(result, "tutors")["cards"] == ["New Tutor"]


def test_old_cached_combo_without_speed_uses_3():
    cards, roles, bracket = deck()
    bracket["combos"] = [{"cards": ["A", "B"], "two_card": True}]
    result = list_score(cards, roles, bracket)
    assert component(result, "combos")["points"] == pytest.approx(1.25 * 3 / 5)


def test_no_bracket_means_no_combo_points():
    cards, roles, _ = deck(tutors=2)
    result = list_score(cards, roles, None)
    assert component(result, "combos")["count"] == 0
    assert component(result, "combos")["points"] == 0
    assert result["score"] == round(2.75 + 0.75 * 2 / 8, 1)


def test_sideboard_and_maybeboard_ignored():
    cards = [_card("Commander", "oid-c", "commander"),
             _card("Side Tutor", "oid-t", "sideboard"),
             _card("Maybe Vault", "oid-v", "maybeboard"),
             _card("Maybe Mox", "oid-m", "maybeboard", game_changer=True)]
    cards[2].name = "Mana Vault"
    result = list_score(cards, {"oid-t": {"tutor"}}, None)
    assert result["card_count"] == 1
    assert result["score"] == 2.8  # 2.75, nothing counted
    assert all(c["count"] == 0 for c in result["components"])


def test_quantity_counts():
    cards = [_card("Commander", "oid-c", "commander"), _card("Relentless Rats", "oid-r", qty=4)]
    result = list_score(cards, {"oid-r": {"draw_engine"}}, None)
    assert component(result, "draw_engines")["count"] == 4
    assert result["card_count"] == 5
