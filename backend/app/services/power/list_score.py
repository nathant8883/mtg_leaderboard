"""The list score: how strong a decklist reads on paper, 1–10, before any game is played.

Score = LIST_BASE + each component's points, at most 10. A capped component grows in a
straight line to its cap; combos score the fastest combo; the curve scores a low average mana
value. Only the commander(s) and the main deck count.

Fitted to public data (December 2026): ScrollVault's 6,532 Archidekt decks put the median
average mana value at 3.17 / 3.16 / 3.11 / 3.04 / 2.20 for brackets 1–5, and Playgroup's
66,865 four-player games found ramp at 2 mana or less wins more while ramp at 3 or more doesn't.
"""
from typing import Any, Optional

from app.models.decklist import DeckCard
from app.services.decklists.bracket import is_tutor
from app.services.decklists.stats import average_mana_value, played

# --- Tuning: every weight and cap in one place ---
LIST_BASE = 2.5
CAPPED = {  # key: (cap, weight)
    "game_changers": (8, 1.75),
    "fast_mana": (6, 1.25),
    "tutors": (8, 0.75),
    "interaction": (15, 0.75),
    "free_interaction": (4, 0.5),
    "draw_engines": (8, 0.5),
    "ramp": (12, 0.5),
}
COMBO_WEIGHT = 1.25
CURVE_WEIGHT = 0.5
CURVE_FULL = 2.2  # cEDH's median average mana value: full points at or below
CURVE_NONE = 3.5  # a slow casual deck: no points at or above
CHEAP_RAMP_MAX_MV = 2  # ramp that costs more doesn't move win rate
DEFAULT_COMBO_SPEED = 3  # combos cached before Spellbook's speed was kept
NON_TWO_CARD_FACTOR = 0.8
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


def _combo_points(bracket: Optional[dict[str, Any]]) -> float:
    combos = (bracket or {}).get("combos") or []
    best = max(((c.get("speed") or DEFAULT_COMBO_SPEED) / 5 * (1.0 if c.get("two_card") else NON_TWO_CARD_FACTOR)
                for c in combos), default=0.0)
    return COMBO_WEIGHT * best


def list_score(cards: list[DeckCard], roles: dict[str, set[str]], bracket: Optional[dict[str, Any]]) -> dict[str, Any]:
    deck = played(cards)
    flagged_gc = {n.lower() for n in (bracket or {}).get("game_changers") or []}

    def card_roles(card: DeckCard) -> Optional[set[str]]:
        return roles.get(card.oracle_id) if card.oracle_id else None

    def is_member(key: str, card: DeckCard) -> bool:
        mine = card_roles(card)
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

    components = []
    for key in ORDER:
        if key == "combos":
            combos = (bracket or {}).get("combos") or []
            components.append({"key": key, "count": len(combos), "points": _combo_points(bracket), "cards": []})
            continue
        members = [c for c in deck if is_member(key, c)]
        count = sum(c.quantity for c in members)
        cap, weight = CAPPED[key]
        components.append({"key": key, "count": count, "points": weight * min(count / cap, 1.0),
                           "cards": sorted({c.name for c in members})})

    average, spells = average_mana_value(deck)
    low = 0.0 if average is None else min(max((CURVE_NONE - average) / (CURVE_NONE - CURVE_FULL), 0.0), 1.0)
    components.append({"key": "curve", "count": spells, "value": average, "points": CURVE_WEIGHT * low, "cards": []})

    score = min(MAX_SCORE, LIST_BASE + sum(c["points"] for c in components))
    return {"score": round(score, 1), "card_count": sum(c.quantity for c in deck), "components": components}
