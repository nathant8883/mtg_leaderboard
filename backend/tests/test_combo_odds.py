"""Combo odds: a goldfish Monte Carlo of a combo online by turn 6, stored on the list."""
import pytest

from app.models.decklist import DeckList
from app.services.decklists import bracket as bracket_service
from app.services.decklists.common import make_card
from app.services.power import combo_odds as odds_service
from app.services.power.combo_odds import is_current, odds_for, odds_key, refresh_stale_combo_odds, simulate

TRIALS = 4000


def card(name, qty=1, board="mainboard", mv=3.0, oid=None, **kw):
    c = make_card(name, qty, board)
    c.mana_value = mv
    c.oracle_id = oid or f"oid-{name}"
    for k, v in kw.items():
        setattr(c, k, v)
    return c


def library(pieces=(), tutors=0, ramp=0, lands=36, commander_mv=4.0):
    """A commander and 99: the pieces, `tutors` one-mana tutors, `ramp` two-mana rocks, Forests, and
    three-mana filler for the rest."""
    cards = [card("The Commander", board="commander", mv=commander_mv)]
    roles: dict[str, set[str]] = {}
    cards += [card(name, mv=mv) for name, mv in pieces]
    for i in range(tutors):
        cards.append(card(f"Tutor {i}", mv=1))
        roles[f"oid-Tutor {i}"] = {"tutor"}
    for i in range(ramp):
        cards.append(card(f"Rock {i}", mv=2))
        roles[f"oid-Rock {i}"] = {"ramp"}
    filler = 99 - (len(cards) - 1) - lands
    cards.append(card("Filler", qty=filler))
    cards.append(card("Forest", qty=lands, mv=0, type_line="Basic Land — Forest"))
    return cards, roles


def combo(*names, needed=0):
    return {"cards": list(names), "two_card": len(names) == 2, "mana_value_needed": needed}


def odds(cards, roles, combos, seed=1):
    return simulate(cards, {"combos": combos}, roles, trials=TRIALS, seed=seed)


def test_no_combos_means_no_odds():
    cards, roles = library(tutors=10)
    assert odds(cards, roles, []) == 0
    assert simulate(cards, None, roles) == 0
    # A combo with a piece the list doesn't play can't come together
    assert odds(cards, roles, [combo("Thassa's Oracle", "Demonic Consultation")]) == 0


def test_thoracle_consult_with_tutors_is_likely():
    pieces = [("Thassa's Oracle", 2), ("Demonic Consultation", 1)]
    pair = [combo("Thassa's Oracle", "Demonic Consultation")]
    with_tutors = odds(*library(pieces, tutors=10, ramp=8), pair)
    drawn_only = odds(*library(pieces, ramp=8), pair)
    assert with_tutors > 0.4 and with_tutors > 10 * drawn_only


def test_a_costly_commander_combo_without_tutors_rarely_fires():
    # The commander (4) and a 7-mana piece: eleven mana in all, the piece drawn naturally
    slow = odds(*library([("Big Piece", 7)]), [combo("The Commander", "Big Piece")])
    assert slow < 0.05
    # The same pair at 1 mana for the piece comes up whenever the piece is drawn
    cheap = odds(*library([("Small Piece", 1)]), [combo("The Commander", "Small Piece")])
    assert cheap > 3 * slow and cheap == pytest.approx(13 / 99, abs=0.03)


def test_five_overlapping_combos_beat_one():
    pieces = [(f"Piece {i}", 2) for i in range(5)]
    one = odds(*library(pieces), [combo("The Commander", "Piece 0")])
    five = odds(*library(pieces), [combo("The Commander", f"Piece {i}") for i in range(5)])
    assert five > 3 * one


def test_tutors_raise_the_odds():
    pieces = [("Piece A", 2), ("Piece B", 2)]
    pair = [combo("Piece A", "Piece B")]
    none, some, many = (odds(*library(pieces, tutors=t), pair) for t in (0, 4, 10))
    assert none < some < many


def test_mana_needed_to_run_it_counts_on_turn_six():
    pieces = [("Piece A", 1), ("Piece B", 1)]
    cheap = odds(*library(pieces, tutors=6), [combo("Piece A", "Piece B")])
    costly = odds(*library(pieces, tutors=6), [combo("Piece A", "Piece B", needed=6)])
    impossible = odds(*library(pieces, tutors=6, lands=20), [combo("Piece A", "Piece B", needed=12)])
    assert costly < cheap and impossible == 0


def test_the_same_list_always_gets_the_same_odds():
    cards, roles = library([("Piece A", 2), ("Piece B", 2)], tutors=4)
    pair = [combo("Piece A", "Piece B")]
    assert simulate(cards, {"combos": pair}, roles, trials=1000) == simulate(cards, {"combos": pair}, roles, trials=1000)


async def stored_list(cards, combos) -> DeckList:
    dl = DeckList(deck_id="d1", player_id="p1", source="moxfield", url="https://moxfield.com/decks/x",
                  source_deck_id="x", cards=cards, version=3)
    dl.bracket = {"combos": combos, "rules": bracket_service.RULES_VERSION}
    dl.bracket_version = 3
    return await dl.insert()


@pytest.mark.asyncio
async def test_odds_are_stored_for_the_list_version(client, monkeypatch):
    cards, roles = library([("Small Piece", 1)])
    dl = await stored_list(cards, [combo("The Commander", "Small Piece")])
    calls = []
    real = odds_service.simulate

    def counting(*args, **kw):
        calls.append(1)
        return real(*args, trials=500)

    monkeypatch.setattr(odds_service, "simulate", counting)
    first = await odds_for(dl, dl.bracket, roles)
    assert calls == [1] and is_current(dl)
    saved = await DeckList.get(dl.id)
    assert saved.combo_odds == first and saved.combo_odds_key == odds_key(saved) == f"3:{bracket_service.RULES_VERSION}:1"
    assert await odds_for(saved, saved.bracket, roles) == first and calls == [1]
    # A new list version, or a bracket that isn't the saved one: worked out again, the second not stored
    await saved.set({DeckList.version: 4, DeckList.bracket_version: 4})
    assert not is_current(saved)
    await odds_for(saved, {"combos": []}, roles)
    assert len(calls) == 2 and not is_current(saved)


@pytest.mark.asyncio
async def test_the_sweep_works_out_stale_odds_once(client, monkeypatch):
    cards, _ = library([("Small Piece", 1)])
    await stored_list(cards, [combo("The Commander", "Small Piece")])
    calls = []
    monkeypatch.setattr(odds_service, "simulate", lambda *a, **kw: calls.append(1) or 0.25)
    assert await refresh_stale_combo_odds() == 1
    assert await refresh_stale_combo_odds() == 0
    assert calls == [1]
    assert (await DeckList.find_one(DeckList.deck_id == "d1")).combo_odds == 0.25
