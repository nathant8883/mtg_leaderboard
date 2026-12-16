"""Deck stats, bracket estimate, the new Scryfall card fields and Moxfield's own bracket."""
import json
from pathlib import Path

from app.models.decklist import DeckCard
from app.services.decklists.bracket import estimate, is_tutor
from app.services.decklists.common import make_card
from app.services.decklists.moxfield import parse_moxfield_deck
from app.services.decklists.scryfall_cards import _apply
from app.services.decklists.stats import deck_stats, pips

FIXTURES = Path(__file__).parent / "fixtures" / "decklists"


def card(name, board="mainboard", qty=1, **kw) -> DeckCard:
    c = make_card(name, qty, board)
    for k, v in kw.items():
        setattr(c, k, v)
    return c


def test_pips_count_hybrid_phyrexian_and_generic():
    found = pips("{2}{W}{W}{U/B}{G/P}{C}")
    assert found["generic"] == 2 and found["W"] == 2 and found["U"] == 0.5 and found["B"] == 0.5
    assert found["G"] == 1 and found["C"] == 1
    assert pips("{1}{G} // {3}{U}")["U"] == 0  # front face only


def test_stats_skip_maybe_and_sideboards_and_lands_from_curve():
    cards = [
        card("Kibo", "commander", type_line="Legendary Creature", mana_value=4, colors=["G"], mana_cost="{2}{G}{G}"),
        card("Sol Ring", type_line="Artifact", mana_value=1, mana_cost="{1}", produced_mana=["C"]),
        card("Forest", qty=30, type_line="Basic Land — Forest", mana_value=0, produced_mana=["G"]),
        card("Llanowar Elves", type_line="Creature — Elf", mana_value=1, colors=["G"], mana_cost="{G}", produced_mana=["G"]),
        card("Fire // Ice", type_line="Instant // Instant", mana_value=4, colors=["U", "R"], mana_cost="{1}{R} // {1}{U}"),
        card("Big Thing", type_line="Creature", mana_value=9, colors=["G"], mana_cost="{7}{G}{G}"),
        card("Monkey Cage", "maybeboard", type_line="Artifact", mana_value=5, mana_cost="{5}"),
        card("Pithing Needle", "sideboard", type_line="Artifact", mana_value=1, mana_cost="{1}"),
    ]
    s = deck_stats(cards)
    assert s["card_count"] == 35
    assert s["nonland_count"] == 4  # commander and lands stay off the curve
    one = s["curve"][1]
    assert one["C"] == 1 and one["G"] == 1
    assert s["curve"][4]["M"] == 1
    assert s["curve"][7]["G"] == 1  # 7+
    assert s["average_mana_value"] == round((1 + 1 + 4 + 9) / 4, 2)
    assert s["total_mana_value"] == 15
    assert s["production"]["G"] == 31 and s["production"]["C"] == 1
    assert s["types"]["Land"] == 30 and s["types"]["Creature"] == 3 and s["types"]["Artifact"] == 1
    assert s["pips"]["G"] == 5 and s["pips"]["R"] == 1 and s["pips"]["U"] == 0


def test_tutor_reads_oracle_text_and_skips_land_searches():
    assert is_tutor(card("Demonic Tutor", oracle_text="Search your library for a card, put that card into your hand, then shuffle."))
    assert is_tutor(card("Worldly Tutor", oracle_text="Search your library for a creature card, reveal it, then shuffle and put the card on top."))
    assert not is_tutor(card("Cultivate", oracle_text="Search your library for up to two basic land cards, reveal those cards, put one onto the battlefield tapped"))
    assert not is_tutor(card("Farseek", oracle_text="Search your library for a Plains, Island, Swamp, or Mountain card and put it onto the battlefield tapped"))


def test_bracket_core_with_nothing_flagged():
    result = estimate([card("Kibo", "commander"), card("Forest", qty=99)], {"cards": [], "combos": []})
    assert result["bracket"] == 2 and result["reasons"] == []


def test_bracket_names_the_cards_and_ignores_the_maybeboard():
    spellbook = {
        "cards": [{"card": {"name": "Armageddon"}, "massLandDenial": True},
                  {"card": {"name": "Time Warp"}, "extraTurn": True}],
        "combos": [{"relevant": True, "definitelyTwoCard": True,
                    "combo": {"uses": [{"card": {"name": "Kiki-Jiki, Mirror Breaker"}}, {"card": {"name": "Zealous Conscripts"}}],
                              "produces": [{"feature": {"name": "Infinite creature tokens with haste"}}]}}],
    }
    cards = [
        card("Kiki-Jiki, Mirror Breaker", "commander"),
        card("Zealous Conscripts", mana_value=5),
        card("Demonic Tutor"),
        card("Time Warp", oracle_text="Target player takes an extra turn after this one."),
        card("Armageddon", "maybeboard", oracle_text="Destroy all lands."),
    ]
    result = estimate(cards, spellbook)
    # Any two-card combo is High-Power now; the one Game Changer alone would be Clash
    assert result["bracket"] == 4
    assert result["game_changers"] == ["Demonic Tutor"]
    assert result["mass_land_denial"] == []
    assert result["combos"][0]["two_card"] is True
    assert result["reasons"] == ["two_card_combos"]

    cards[-1].board = "mainboard"
    result = estimate(cards, spellbook)
    assert result["bracket"] == 5 and result["reasons"] == ["mass_land_denial"]


GAME_CHANGERS = ["Demonic Tutor", "Rhystic Study", "Cyclonic Rift", "Smothering Tithe", "Force of Will",
                 "Necropotence", "Vampiric Tutor"]
FAST = ["Mana Vault", "Chrome Mox", "Mox Diamond", "Ancient Tomb"]


def test_game_changers_set_clash_high_power_and_unlimited():
    for count, bracket in ((1, 3), (3, 3), (4, 4), (6, 4), (7, 5)):
        result = estimate([card(n) for n in GAME_CHANGERS[:count]], None)
        assert result["bracket"] == bracket, count
        assert result["reasons"] == ["game_changers"]
        assert result["spellbook"] is False


def test_fast_mana_game_changers_are_high_power_and_four_are_unlimited():
    result = estimate([card("Mana Vault")], None)
    assert result["bracket"] == 4 and result["reasons"] == ["fast_mana_game_changers"]
    assert result["fast_mana_game_changers"] == ["Mana Vault"] and result["game_changers"] == ["Mana Vault"]
    three = estimate([card(n) for n in FAST[:3]], None)
    assert three["bracket"] == 4 and three["reasons"] == ["fast_mana_game_changers"]
    four = estimate([card(n) for n in FAST], None)
    assert four["bracket"] == 5 and four["reasons"] == ["fast_mana_game_changers"]


def test_the_game_changers_list_is_ours_not_scryfalls():
    # Scryfall's flag on a saved card lags the list: Consecrated Sphinx came off, Griselbrand and Mox Opal went on
    result = estimate([card("Consecrated Sphinx", game_changer=True), card("Griselbrand"), card("Mox Opal")], None)
    assert result["game_changers"] == ["Griselbrand", "Mox Opal"]
    assert result["fast_mana_game_changers"] == ["Mox Opal"]
    assert estimate([card("Sol Ring")], None)["bracket"] == 2


def test_a_double_faced_game_changer_counts_by_its_front():
    assert estimate([card("Mana Drain // Something")], None)["game_changers"] == ["Mana Drain // Something"]


def test_more_than_one_extra_turn_is_high_power_and_one_is_not():
    turn = "Take an extra turn after this one."
    one = estimate([card("Time Warp", oracle_text=turn)], None)
    assert one["bracket"] == 2
    two = estimate([card("Time Warp", oracle_text=turn), card("Temporal Manipulation", oracle_text=turn)], None)
    assert two["bracket"] == 4 and two["reasons"] == ["extra_turns"]


def test_the_rules_that_reach_the_bracket_set_it():
    cards = [card(n) for n in GAME_CHANGERS[:2]] + [card("Armageddon", oracle_text="Destroy all lands.")]
    result = estimate(cards, None)
    assert result["bracket"] == 5 and result["reasons"] == ["mass_land_denial"]


def test_scryfall_apply_keeps_both_faces_of_an_mdfc():
    c = make_card("Valki, God of Lies", 1, "mainboard")
    _apply(c, {
        "id": "x", "oracle_id": "o", "name": "Valki, God of Lies // Tibalt, Cosmic Impostor", "layout": "modal_dfc",
        "cmc": 2, "type_line": "Legendary Creature — God // Legendary Planeswalker — Tibalt",
        "color_identity": ["B", "R"], "keywords": [], "game_changer": False,
        "card_faces": [
            {"mana_cost": "{1}{B}", "colors": ["B"], "oracle_text": "Valki text"},
            {"mana_cost": "{5}{B}{R}", "colors": ["B", "R"], "oracle_text": "Tibalt text"},
        ],
    }, keep_printing=False)
    assert c.mana_cost == "{1}{B} // {5}{B}{R}"
    assert c.colors == ["B", "R"]
    assert c.oracle_text == "Valki text\n//\nTibalt text"
    assert c.layout == "modal_dfc"


def test_scryfall_apply_single_face_fields():
    c = make_card("Sol Ring", 1, "mainboard")
    _apply(c, {"id": "s", "oracle_id": "o", "name": "Sol Ring", "cmc": 1, "mana_cost": "{1}", "colors": [],
               "produced_mana": ["C"], "game_changer": True, "keywords": [], "oracle_text": "{T}: Add {C}{C}.",
               "type_line": "Artifact", "color_identity": []}, keep_printing=False)
    assert c.mana_cost == "{1}" and c.produced_mana == ["C"] and c.game_changer is True


def test_moxfield_bracket_is_kept():
    data = json.loads((FIXTURES / "moxfield_real_trimmed.json").read_text())
    data["bracket"], data["autoBracket"] = 3, 2
    parsed = parse_moxfield_deck(data, "id", "https://moxfield.com/decks/id")
    assert (parsed.bracket, parsed.auto_bracket) == (3, 2)
    data["bracket"] = None
    data.pop("autoBracket")
    parsed = parse_moxfield_deck(data, "id", "https://moxfield.com/decks/id")
    assert (parsed.bracket, parsed.auto_bracket) == (None, None)


def test_an_extra_turn_gifted_to_an_opponent_is_not_an_extra_turn():
    perch = card("Perch Protection", oracle_text=(
        "Gift an extra turn (You may promise an opponent a gift as you cast this spell. If you do, they take an "
        "extra turn after this one.)\nCreate four 2/2 blue Bird creature tokens with flying."))
    warp = card("Time Warp", oracle_text="Target player takes an extra turn after this one.")
    unknown = card("Some Turn Spell")
    spellbook = {"cards": [{"card": {"name": n}, "extraTurn": True}
                           for n in ("Perch Protection", "Time Warp", "Some Turn Spell")], "combos": []}
    result = estimate([perch, warp, unknown], spellbook)
    assert result["extra_turns"] == ["Some Turn Spell", "Time Warp"]


# --- Bracket rules v3: Oct 2025 brackets and Spellbook's own tag ---

def _two_card_entry(a="Thassa's Oracle", b="Demonic Consultation", **combo_kw):
    return {"relevant": True, "definitelyTwoCard": True,
            "combo": {"uses": [{"card": {"name": a}}, {"card": {"name": b}}],
                      "produces": [{"feature": {"name": "Win the game"}}], **combo_kw}}


def test_tutors_no_longer_raise_bracket():
    tutor_text = "Search your library for a card, put that card into your hand, then shuffle."
    cards = [card(f"Tutor {i}", oracle_text=tutor_text) for i in range(5)]
    result = estimate(cards, {"cards": [], "combos": []})
    assert result["bracket"] == 2
    assert "tutors" not in result["reasons"]
    assert len(result["tutors"]) == 5


def test_spellbook_grade_no_longer_sets_the_bracket():
    result = estimate([card("Forest", qty=99)], {"bracketTag": "R", "cards": [], "combos": []})
    assert result["bracket"] == 2 and result["reasons"] == []


def test_any_two_card_combo_is_high_power():
    # Clash allows no two-card combos at all now, early or late, whatever the pieces cost
    cards = [card("Marneus Calgar", "commander", mana_value=6), card("Ashnod's Altar", mana_value=3),
             card("Pitiless Plunderer", mana_value=4)]
    entry = _two_card_entry("Ashnod's Altar", "Pitiless Plunderer", manaValueNeeded=0)
    result = estimate(cards, {"cards": [], "combos": [entry]})
    assert result["bracket"] == 4 and result["reasons"] == ["two_card_combos"]
    assert "early" not in result["combos"][0]


def test_the_commander_counts_as_one_of_the_cards():
    # Marneus Calgar + Ashnod's Altar + Pitiless Plunderer: two-card to Spellbook, three cards to us
    cards = [card("Marneus Calgar", "commander", mana_value=6), card("Ashnod's Altar", mana_value=3),
             card("Pitiless Plunderer", mana_value=4), card("Smothering Tithe")]
    entry = {"relevant": True, "definitelyTwoCard": True,
             "combo": {"uses": [{"card": {"name": n}} for n in ("Marneus Calgar", "Ashnod's Altar", "Pitiless Plunderer")],
                       "produces": [{"feature": {"name": "Infinite death triggers"}}]}}
    result = estimate(cards, {"cards": [], "combos": [entry]})
    assert result["combos"][0]["two_card"] is False
    assert result["bracket"] == 3 and result["reasons"] == ["game_changers"]


def test_a_card_the_combo_needs_but_does_not_name_counts():
    # Shalai and Hallar + Leonardo needs a card that gives Shalai lifelink: three cards
    cards = [card("Shalai and Hallar", "commander"), card("Leonardo, Cutting Edge")]
    entry = _two_card_entry("Shalai and Hallar", "Leonardo, Cutting Edge")
    entry["combo"]["produces"] = [{"feature": {"name": "Infinite damage"}}]
    entry["combo"]["requires"] = [{"template": {"name": "Card That Gives Lifelink"}, "quantity": 1}]
    result = estimate(cards, {"cards": [], "combos": [entry]})
    assert result["combos"][0]["two_card"] is False and result["bracket"] == 2
    del entry["combo"]["requires"]
    assert estimate(cards, {"cards": [], "combos": [entry]})["bracket"] == 4


def test_a_commander_and_one_card_is_a_two_card_combo():
    cards = [card("Kiki-Jiki, Mirror Breaker", "commander"), card("Zealous Conscripts")]
    entry = _two_card_entry("Kiki-Jiki, Mirror Breaker", "Zealous Conscripts")
    assert estimate(cards, {"cards": [], "combos": [entry]})["bracket"] == 4


def test_a_two_card_combo_counts_only_when_it_wins_goes_infinite_or_locks():
    cards = [card("Swords to Plowshares"), card("Jumbo Cactuar")]

    def entry(*results, lock=False):
        e = _two_card_entry("Swords to Plowshares", "Jumbo Cactuar")
        e["combo"]["produces"] = [{"feature": {"name": r}} for r in results]
        e["lock"] = lock
        return e

    lifegain = estimate(cards, {"cards": [], "combos": [entry("Near-infinite lifegain")]})
    assert lifegain["bracket"] == 2 and lifegain["combos"][0]["decisive"] is False
    assert lifegain["combos"][0]["two_card"] is True
    for results in (["Infinite damage"], ["Target opponent loses the game"], ["Win the game"],
                    ["Near-infinite lifegain", "Draw cards", "Scry", "Win the game"]):
        assert estimate(cards, {"cards": [], "combos": [entry(*results)]})["bracket"] == 4, results
    assert estimate(cards, {"cards": [], "combos": [entry("Opponents can't untap", lock=True)]})["bracket"] == 4
    tutor_all = entry("Put all creature cards from your library onto the battlefield")
    assert estimate(cards, {"cards": [], "combos": [tutor_all]})["bracket"] == 2


def test_a_combo_of_three_or_more_cards_is_not_counted():
    entry = _two_card_entry()
    entry["definitelyTwoCard"] = False
    assert estimate([card("Forest", qty=99)], {"cards": [], "combos": [entry]})["bracket"] == 2


def test_combo_keeps_speed_salt_lock():
    entry = _two_card_entry(salt=3.47, saltVoteCount=32, manaValueNeeded=3, bracketTag="R")
    entry.update({"speed": 5, "lock": False})
    combo = estimate([card("Forest", qty=99)], {"cards": [], "combos": [entry]})["combos"][0]
    assert combo["speed"] == 5
    assert combo["salt"] == 3.47
    assert combo["salt_votes"] == 32
    assert combo["mana_value_needed"] == 3
    assert combo["bracket_tag"] == "R"
    assert combo["lock"] is False


def test_rules_version_is_10():
    from app.services.decklists.bracket import RULES_VERSION
    assert RULES_VERSION == 10
    assert estimate([card("Forest", qty=99)], None)["rules"] == 10


MASS_LAND_DENIAL = {
    "Armageddon": "Destroy all lands.",
    "Ruination": "Destroy all nonbasic lands.",
    "Jokulhaups": "Destroy all artifacts, creatures, and lands. They can't be regenerated.",
    "Wildfire": "Each player sacrifices four lands. Wildfire deals 4 damage to each creature.",
    "Back to Basics": "Nonbasic lands don't untap during their controllers' untap steps.",
    "Apocalypse": "Exile all permanents. You discard your hand.",
}
# Wipes that spare lands, a land that eats its owner's own lands, and a one-land tap-down (all in precons)
NOT_MASS_LAND_DENIAL = {
    "Boompile": "{T}: Flip a coin. If you win the flip, destroy all nonland permanents.",
    "Crisis of Conscience": "Choose one —\n• Destroy all tokens.\n• Destroy all nonland, nontoken permanents.",
    "Planar Outburst": "Destroy all nonland creatures.\nAwaken 4—{5}{W}{W}{W}",
    "Perilous Vault": "{5}, {T}, Exile this artifact: Exile all nonland permanents.",
    "Scourglass": "{T}, Sacrifice this artifact: Destroy all permanents except for artifacts and lands. "
                  "Activate only during your upkeep.",
    "Lotus Field": "Hexproof\nThis land enters tapped.\nWhen this land enters, sacrifice two lands.\n"
                   "{T}: Add three mana of any one color.",
    "Tectonic Hellion": "Haste\nWhenever this creature attacks, each player who controls the most lands "
                        "sacrifices two lands of their choice.",
    "Vorinclex, Voice of Hunger": "Trample\nWhenever an opponent taps a land for mana, that land doesn't untap "
                                  "during its controller's next untap step.",
}


def test_mass_land_denial_reads_oracle_text():
    for name, text in MASS_LAND_DENIAL.items():
        assert estimate([card(name, oracle_text=text)], None)["mass_land_denial"] == [name], name


def test_a_planeswalkers_ultimate_is_not_mass_land_denial():
    liliana = card("Liliana, Dreadhorde General", type_line="Legendary Planeswalker — Liliana",
                   oracle_text="−9: Each opponent chooses a permanent they control of each permanent type and sacrifices the rest.")
    result = estimate([liliana], {"cards": [{"card": {"name": "Liliana, Dreadhorde General"}, "massLandDenial": True}], "combos": []})
    assert result["mass_land_denial"] == [] and result["bracket"] == 2
    armageddon = card("Armageddon", type_line="Sorcery", oracle_text="Destroy all lands.")
    assert estimate([armageddon], None)["bracket"] == 5


def test_wipes_that_spare_lands_are_not_mass_land_denial():
    for name, text in NOT_MASS_LAND_DENIAL.items():
        result = estimate([card(name, oracle_text=text)], None)
        assert result["mass_land_denial"] == [], name
        assert result["bracket"] == 2, name
