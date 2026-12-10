"""The list score: how strong a decklist reads on paper, 1–10, before any game is played.

Score = LIST_BASE + each component's points, at most 10. A capped component grows in a
straight line to its cap; combos score their odds of being online by turn 6 (below); the curve
scores a low average mana value; synergy scores how on-theme the spells are for the commander (EDHREC, see
commander_synergy.py), from 0 up to SYNERGY_FULL; the mana base scores whether the list can cast
its spells (Karsten's lands and coloured sources, see mana_base.py). Only the commander(s) and the
main deck count. A list without synergy (EDHREC off, or no page for its commander) scores it as 0,
the value of an unknown card.

Combo points = COMBO_WEIGHT × combo odds: the chance, from a goldfish simulation, that the list
has one of its combos online by its own turn 6 (see combo_odds.py).

Fitted to public data (December 2026): ScrollVault's 6,532 Archidekt decks put the median
average mana value at 3.17 / 3.16 / 3.11 / 3.04 / 2.20 for brackets 1–5, and Playgroup's
66,865 four-player games found ramp at 2 mana or less wins more while ramp at 3 or more doesn't.

Recalibrated with synergy, the mana base and combo odds (December 2026) on the 92 precons since
2023 (precons.json), which pins the level: their median list score is 4.0. Synergy saturates early on
purpose: EDHREC's page for a precon's commander is mostly that precon, so precons sit at +38%
(median); full points at +15% rewards a list built around its commander without paying precons for
being precons.

Weights fitted to declared brackets (December 2026, scripts/fit_weights.py, write-up in
docs/plans/2026-12-09-power-weight-fit.md): 1,500 public Archidekt Commander decks, 300 for each
bracket its owner set (the most viewed, updated since brackets launched), scored by this pipeline.
A proportional-odds (ordinal logistic) model with non-negative weights, caps and shapes unchanged,
put the declared bracket on one weighted sum; its weights, scaled so the scores spread over the
sample as before, are the ones below, and LIST_BASE puts the precons' median back at 4.0 (10th–90th
percentile 3.9–4.3). Five-fold cross-validation, by owner: exact bracket 57% → 59%, within one 94% →
95%, rank correlation 0.84 → 0.86. Declared brackets 1–5 land at medians 3.6 / 3.9 / 4.5 / 6.2 / 9.0.
Game Changers, combo odds and fast mana carry the score. Draw engines and the mana base fit to 0:
nearly every list fills them, and cEDH lists fill them least (fewer draw engines, fewer lands than
Karsten's count). Tutors and interaction add little beside Game Changers and fast mana, and synergy
mostly tells bracket 1, where lists are off-theme for their commander, from the rest.
"""
from typing import Any, Optional

from app.models.decklist import DeckCard
from app.services.decklists.bracket import is_tutor
from app.services.decklists.stats import average_mana_value, played
from app.services.power.commander_synergy import deck_synergy
from app.services.power.mana_base import mana_base

# --- Tuning: every weight and cap in one place ---
LIST_BASE = 2.85
CAPPED = {  # key: (cap, weight)
    "game_changers": (8, 2.75),
    "fast_mana": (6, 1.2),
    "tutors": (8, 0.1),
    "interaction": (15, 0.15),
    "free_interaction": (4, 0.35),
    "draw_engines": (8, 0.0),
    "ramp": (12, 0.35),
}
COMBO_WEIGHT = 1.6  # times the combo odds, 0–1
CURVE_WEIGHT = 0.25
CURVE_FULL = 2.2  # cEDH's median average mana value: full points at or below
CURVE_NONE = 3.5  # a slow casual deck: no points at or above
SYNERGY_WEIGHT = 0.75
SYNERGY_FULL = 0.15  # deck synergy (a fraction: 0.15 is +15%) that earns full points; none at 0 or below
MANA_WEIGHT = 0.0  # times the mana base, 0–1
CHEAP_RAMP_MAX_MV = 2  # ramp that costs more doesn't move win rate
MAX_SCORE = 10.0

ORDER = ("game_changers", "combos", "fast_mana", "tutors", "interaction", "free_interaction", "draw_engines", "ramp")

# Fast mana by name: tag-based fast mana pulls in slow lands and rituals that don't race.
# Sol Ring is left out on purpose: every precon has it.
FAST_MANA: frozenset[str] = frozenset({
    "Mana Vault", "Grim Monolith", "Chrome Mox", "Mox Diamond", "Mox Opal", "Mox Amber", "Mox Jasper",
    "Lotus Petal", "Lion's Eye Diamond", "Simian Spirit Guide", "Elvish Spirit Guide", "Ancient Tomb",
    "City of Traitors", "Gemstone Caverns",
    "Dark Ritual", "Cabal Ritual", "Rite of Flame", "Seething Song", "Desperate Ritual", "Pyretic Ritual",
    "Culling the Weak", "Jeska's Will", "Carpet of Flowers",
    "Mana Crypt", "Jeweled Lotus", "Dockside Extortionist",
})

_ROLE = {"interaction": "interaction", "free_interaction": "free_interaction", "draw_engines": "draw_engine"}


def role_members(deck: list[DeckCard], roles: dict[str, set[str]], bracket: Optional[dict[str, Any]]
                 ) -> dict[str, list[DeckCard]]:
    """The played cards behind each capped component (tutors, ramp...), as the list score counts them."""
    flagged_gc = {n.lower() for n in (bracket or {}).get("game_changers") or []}

    def is_member(key: str, card: DeckCard) -> bool:
        mine = roles.get(card.oracle_id) if card.oracle_id else None
        if key == "game_changers":
            return card.game_changer or card.name.lower() in flagged_gc
        if key == "fast_mana":
            return card.name in FAST_MANA
        if key == "tutors":
            return "tutor" in mine if mine is not None else is_tutor(card)
        if key == "ramp":
            cheap = (card.mana_value or 0) <= CHEAP_RAMP_MAX_MV
            return card.name in FAST_MANA or (cheap and "ramp" in (mine or ()))
        return _ROLE[key] in (mine or ())

    return {key: [c for c in deck if is_member(key, c)] for key in CAPPED}


def list_score(cards: list[DeckCard], roles: dict[str, set[str]], bracket: Optional[dict[str, Any]],
               synergy: Optional[dict[str, float]] = None, combo_odds: Optional[float] = None) -> dict[str, Any]:
    """`synergy` is the commander's EDHREC table (commander_synergy.synergy_tables); None when absent.
    `combo_odds` is the list's stored chance of a combo by turn 6 (combo_odds.py); None when not yet
    worked out, which scores the combos as 0."""
    deck = played(cards)
    members_of = role_members(deck, roles, bracket)
    components = []
    for key in ORDER:
        if key == "combos":
            combos = (bracket or {}).get("combos") or []
            odds = combo_odds if combos and combo_odds is not None else 0.0 if not combos else None
            components.append({"key": key, "count": len(combos), "value": odds,
                               "points": COMBO_WEIGHT * (odds or 0.0), "cards": []})
            continue
        members = members_of[key]
        count = sum(c.quantity for c in members)
        cap, weight = CAPPED[key]
        components.append({"key": key, "count": count, "points": weight * min(count / cap, 1.0),
                           "cards": sorted({c.name for c in members})})

    average, spells = average_mana_value(deck)
    low = 0.0 if average is None else min(max((CURVE_NONE - average) / (CURVE_NONE - CURVE_FULL), 0.0), 1.0)
    components.append({"key": "curve", "count": spells, "value": average, "points": CURVE_WEIGHT * low, "cards": []})

    on_theme = deck_synergy(deck, synergy)
    full = 0.0 if on_theme is None else min(max(on_theme / SYNERGY_FULL, 0.0), 1.0)
    components.append({"key": "synergy", "count": 0, "value": on_theme, "points": SYNERGY_WEIGHT * full, "cards": []})

    mana = mana_base(deck)
    components.append({"key": "mana", "count": 0, "value": mana["score"] if mana else None, "detail": mana,
                       "points": MANA_WEIGHT * mana["score"] if mana else 0.0, "cards": []})

    score = min(MAX_SCORE, LIST_BASE + sum(c["points"] for c in components))
    return {"score": round(score, 1), "exact": score, "card_count": sum(c.quantity for c in deck), "components": components}
