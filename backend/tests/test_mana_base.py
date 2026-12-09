"""The mana base: lands, coloured sources and untapped lands, by Frank Karsten's numbers."""
import pytest

from app.services.decklists.common import make_card
from app.services.power import mana_base as mb
from app.services.power.mana_base import cheap_draw, cheap_ramp, mana_base, sources_wanted, tapped

BASICS = {"W": "Plains", "U": "Island", "B": "Swamp", "R": "Mountain", "G": "Forest"}


def card(name, qty=1, board="mainboard", **kw):
    c = make_card(name, qty, board)
    for k, v in kw.items():
        setattr(c, k, v)
    return c


def basic(colour, qty):
    return card(BASICS[colour], qty, type_line=f"Basic Land — {BASICS[colour]}", produced_mana=[colour],
                oracle_text=f"({{T}}: Add {{{colour}}}.)")


def land(name, colours, qty=1, text=""):
    return card(name, qty, type_line="Land", produced_mana=list(colours), oracle_text=text)


def spell(name, cost, mv, qty=1, type_line="Sorcery", **kw):
    return card(name, qty, mana_cost=cost, mana_value=mv, type_line=type_line, **kw)


def commander(identity, cost="{4}", mv=4):
    return card("The Commander", board="commander", type_line="Legendary Creature", mana_cost=cost, mana_value=mv,
                color_identity=list(identity))


def test_karstens_99_card_table():
    assert sources_wanted(1, 1) == 19  # C
    assert sources_wanted(1, 3) == 18  # 2C
    assert sources_wanted(2, 3) == 28  # 1CC
    assert sources_wanted(3, 3) == 36  # CCC
    assert sources_wanted(2, 1) == 30  # no such cost: the nearest cell, CC
    assert sources_wanted(1, 9) == 14  # past the table: 5C
    assert sources_wanted(6, 6) == 36  # more pips than the table: four, 1CCCC


def test_taplands_and_conditional_ones():
    assert tapped(basic("W", 1)) == 0
    assert tapped(land("Azorius Chancery", "WU", text="This land enters tapped.\nWhen this land enters, return a land.")) == 1
    assert tapped(land("Old Gainland", "WU", text="Old Gainland enters the battlefield tapped.")) == 1
    assert tapped(land("Hallowed Fountain", "WU",
                       text="As this land enters, you may pay 2 life. If you don't, it enters tapped.")) == 0.25
    assert tapped(land("Glacial Fortress", "WU",
                       text="This land enters tapped unless you control a Plains or an Island.")) == 0.25
    wilds = "{T}, Sacrifice this land: Search your library for a basic land card, put it onto the battlefield tapped, then shuffle."
    assert tapped(land("Evolving Wilds", "", text=wilds)) == 1
    assert tapped(land("Fabled Passage", "", text=wilds + " Then if you control four or more lands, untap that land.")) == 0.25


def test_karstens_cheap_draw_and_ramp():
    assert cheap_draw(spell("Brainstorm", "{U}", 1, type_line="Instant", oracle_text="Draw three cards, then put two cards from your hand on top."))
    assert cheap_draw(spell("Elvish Visionary", "{1}{G}", 2, type_line="Creature — Elf",
                            oracle_text="When this creature enters, draw a card."))
    assert not cheap_draw(spell("Phyrexian Arena", "{1}{B}{B}", 3, type_line="Enchantment",
                                oracle_text="At the beginning of your upkeep, you draw a card and you lose 1 life."))
    assert cheap_ramp(spell("Arcane Signet", "{2}", 2, type_line="Artifact",
                            oracle_text="{T}: Add one mana of any color in your commander's color identity."))
    assert cheap_ramp(spell("Rampant Growth", "{1}{G}", 2, oracle_text=(
        "Search your library for a basic land card, put that card onto the battlefield tapped, then shuffle.")))
    assert cheap_ramp(spell("Llanowar Elves", "{G}", 1, type_line="Creature — Elf Druid", oracle_text="{T}: Add {G}."))
    assert not cheap_ramp(spell("Cultivate", "{2}{G}", 3, oracle_text="Search your library for up to two basic land cards"))
    assert not cheap_ramp(basic("G", 1))


def mono(lands=36, taplands=0, spells=63, cost="{1}{G}", mv=2):
    cards = [commander("G"), basic("G", lands - taplands), spell("Green Spell", cost, mv, qty=spells)]
    if taplands:
        cards.append(land("Tapped Forest", "G", taplands, "This land enters tapped."))
    return cards


def test_mono_colour_scores_full():
    result = mana_base(mono())
    # 31.42 + 3.13 × 2 = 37.7 lands wanted: 36 is within the formula's error of 2.75
    assert result["recommended_lands"] == pytest.approx(37.7)
    assert result["lands"] == 36 and result["untapped"] == 1 and result["sources"] == 1
    assert result["parts"] == {"lands": 1, "sources": 1, "untapped": 1}
    assert result["score"] == pytest.approx(1)


def test_five_colours_fall_short_of_karstens_sources():
    gate = "This land enters tapped."
    cards = [commander("WUBRG", "{W}{U}{B}{R}{G}", 5)]
    cards += [basic(c, 4) for c in "WUBRG"]  # 20 basics
    cards += [land("Command Tower", "WUBRG"), land("Prismatic Gate", "WUBRG", 16, gate)]  # 37 lands
    cards += [spell(f"{c} Spell", f"{{1}}{{{c}}}{{{c}}}", 3, qty=12) for c in "WUBRG"]  # 60 spells, 1CC
    result = mana_base(cards)
    # 21 sources of each colour where a 1CC spell wants 28; the commander, gold, wants 15 + 1 of each and has them
    shares = [21 / 28] * 60 + [1.0]
    met = sum(shares) / len(shares)
    assert result["sources"] == pytest.approx(met, abs=0.001)
    assert result["parts"]["sources"] == pytest.approx((met - 0.6) / 0.4)
    # 16 of 37 lands enter tapped
    assert result["untapped"] == pytest.approx(21 / 37, abs=0.001)
    assert result["parts"]["untapped"] == pytest.approx((21 / 37 - 0.4) / 0.48)
    # 31.42 + 3.13 × 3 = 40.8 wanted, 37 run: 3.8 short, past the 2.75 of error
    assert result["parts"]["lands"] == pytest.approx(1 - (40.81 - 37 - 2.75) / 5.5)
    assert result["score"] < mana_base(mono())["score"]


def test_too_few_lands():
    result = mana_base(mono(lands=28, spells=71, cost="{2}{G}", mv=3))
    # 40.8 wanted, 28 run: more than three times the formula's error short
    assert result["parts"]["lands"] == 0
    assert result["parts"]["sources"] == 1  # 28 Forests still cast 2G spells
    assert mana_base(mono(lands=34, spells=65, cost="{2}{G}", mv=3))["parts"]["lands"] == pytest.approx(
        1 - (40.81 - 34 - 2.75) / 5.5)


def test_cheap_draw_and_ramp_lower_the_lands_wanted():
    signet = spell("Arcane Signet", "{2}", 2, qty=10, type_line="Artifact",
                   oracle_text="{T}: Add one mana of any color in your commander's color identity.")
    result = mana_base(mono(spells=53) + [signet])
    assert result["recommended_lands"] == pytest.approx(31.42 + 3.13 * 2 - 0.28 * 10, abs=0.05)


def test_many_taplands():
    result = mana_base(mono(taplands=20))
    assert result["untapped"] == pytest.approx(16 / 36, abs=0.001)
    assert result["parts"]["untapped"] == pytest.approx((16 / 36 - 0.4) / 0.48)
    assert mana_base(mono(taplands=30))["parts"]["untapped"] == 0
    assert mana_base(mono(taplands=4))["parts"]["untapped"] == 1  # 89% untapped
    # Shocks and checks count a quarter each
    shocks = [commander("G"), basic("G", 16), land("Shock", "G", 20, "If you don't, it enters tapped."),
              spell("Green Spell", "{1}{G}", 2, qty=63)]
    assert mana_base(shocks)["untapped"] == pytest.approx(1 - 5 / 36, abs=0.001)


def test_one_drops_count_only_untapped_lands():
    cards = mono(lands=36, taplands=26, spells=63, cost="{G}", mv=1)
    # 10 untapped Forests where a one-drop wants 19
    assert mana_base(cards)["sources"] == pytest.approx(10 / 19, abs=0.001)
    assert mana_base(mono(lands=36, taplands=26))["sources"] == 1  # two-drops count all 36


def test_nonland_sources_count_as_karsten_counts_them():
    dork = spell("Birds", "{1}", 1, qty=4, type_line="Creature — Bird", produced_mana=["W", "U", "B", "R", "G"],
                 oracle_text="{T}: Add one mana of any color.")
    rock = spell("Signet", "{2}", 2, qty=4, type_line="Artifact", produced_mana=["U", "G"],
                 oracle_text="{1}, {T}: Add {U}{G}.")
    base = [commander("GU"), basic("G", 30), basic("U", 6)]
    two = spell("Two", "{U}{U}", 2, qty=10)
    three = spell("Three", "{1}{U}{U}", 3, qty=10)
    # A 2-drop sees the dorks at half; a 3-drop also sees the rocks at three-quarters
    assert mana_base(base + [dork, rock, two])["sources"] == pytest.approx((6 + 2) / 30, abs=0.001)
    assert mana_base(base + [dork, rock, three])["sources"] == pytest.approx((6 + 2 + 3) / 28, abs=0.001)


def test_fetches_pathways_and_mdfcs():
    deck = {"W", "U", "B"}
    delta = land("Polluted Delta", "", text="Pay 1 life, Sacrifice this land: Search your library for an Island or Swamp card")
    assert mb._land_colours(delta, deck) == ({"U", "B"}, 1.0)
    vista = land("Prismatic Vista", "", text="Search your library for a basic land card, put it onto the battlefield")
    assert mb._land_colours(vista, deck) == ({"W", "U", "B"}, pytest.approx(2 / 3))
    assert mb._land_colours(vista, {"W", "U"})[1] == 1.0
    pathway = land("Hengegate Pathway", "WU")
    pathway.layout, pathway.type_line = "modal_dfc", "Land // Land"
    assert mb._land_colours(pathway, deck) == ({"W", "U"}, pytest.approx(2 / 3))
    mdfc = spell("Emeria's Call", "{4}{W}{W}{W}", 7, type_line="Sorcery // Land", layout="modal_dfc", produced_mana=["W"])
    result = mana_base([commander("W"), basic("W", 35), mdfc, spell("White", "{1}{W}{W}", 3, qty=63)])
    assert result["lands"] == pytest.approx(35.4)


def test_hybrid_and_phyrexian_pips_ask_for_no_colour():
    assert mb.pure_pips("{2}{W/U}{G/P}{B}") == ({"B": 1}, 5)
    assert mb.pure_pips("{X}{R}{R}") == ({"R": 2}, 2)
    assert mb.pure_pips("{1}{G} // {3}{G}{G}") == ({"G": 1}, 2)


def test_no_lands_or_no_spells_means_no_mana_base():
    assert mana_base([commander("G"), spell("Spell", "{G}", 1, qty=99)]) is None
    assert mana_base([commander("G"), basic("G", 99)]) is None
    assert mana_base([card("Side", board="sideboard")]) is None
