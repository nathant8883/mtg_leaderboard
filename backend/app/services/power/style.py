"""A deck's style, from its list alone: how fast it is, how much it interacts, and one strategy word.

The Style tab on a player's page averages these over the player's listed decks; games played weigh nothing.

Speed is the mean of four parts, each 0 to 1: a low curve (as the list score counts it), ramp that costs 2 or less,
fast mana and the odds of a combo by turn 6. Interaction is the list's interaction and free interaction against the
list score's cap. Both are raw; the apps place them on lines that run from the pod's slowest list to its fastest.

The strategy word, first rule that fits:
  combo      a combo it can assemble by turn 6 in at least one game in ten;
  control    heavy interaction and card draw, and fewer than 30 creatures;
  creatures  30 or more creatures on a curve of 3.5 or less;
  big mana   10 or more cheap ramp on a curve of 3.5 or more;
  midrange   otherwise.
Tuned on the first pod's 35 lists (2026-12-11): 3 combo, 5 control, 9 creatures, 3 big mana, the rest midrange.
"""
from typing import Any, Optional

from app.models.decklist import DeckCard
from app.services.decklists.stats import played
from app.services.power.list_score import CURVE_FULL, CURVE_NONE

# --- Tuning ---
SPEED_RAMP_CAP = 12  # cheap ramp for a full part, as the list score caps it
SPEED_FAST_MANA_CAP = 6
INTERACTION_CAP = 25  # interaction and free interaction together; 19 left a third of the first pod's lists full
COMBO_ODDS = 0.10
CONTROL_INTERACTION = 15
CONTROL_DRAW = 8
CONTROL_CREATURES_BELOW = 30
CREATURES_AT_LEAST = 30
CREATURES_CURVE_AT_MOST = 3.5
BIG_MANA_RAMP = 10
BIG_MANA_CURVE_AT_LEAST = 3.5

STRATEGIES = ("combo", "control", "creatures", "big_mana", "midrange")


def _front(type_line: Optional[str]) -> str:
    return (type_line or "").split("//")[0]


def creature_count(cards: list[DeckCard]) -> int:
    """Creatures in the 99: the commander left out, a card counted by its front face."""
    return sum(c.quantity for c in played(cards) if c.board != "commander" and "Creature" in _front(c.type_line))


def deck_style(cards: list[DeckCard], score: dict[str, Any]) -> dict[str, Any]:
    """Speed and interaction (raw, 0 to 1) and the strategy word of a list, from its cards and its list score."""
    parts = {c["key"]: c for c in score["components"]}
    count = lambda key: parts[key]["count"] if key in parts else 0  # noqa: E731
    odds = (parts.get("combos") or {}).get("value") or 0.0
    curve = (parts.get("curve") or {}).get("value")
    # A low curve as the list score counts it: full at 2.2, none at 3.5
    low = 0.0 if curve is None else min(max((CURVE_NONE - curve) / (CURVE_NONE - CURVE_FULL), 0.0), 1.0)
    speed = (low + min(count("ramp") / SPEED_RAMP_CAP, 1.0)
             + min(count("fast_mana") / SPEED_FAST_MANA_CAP, 1.0) + min(odds, 1.0)) / 4
    interaction = min((count("interaction") + count("free_interaction")) / INTERACTION_CAP, 1.0)
    creatures = creature_count(cards)

    if odds >= COMBO_ODDS:
        strategy = "combo"
    elif count("interaction") >= CONTROL_INTERACTION and count("draw_engines") >= CONTROL_DRAW and creatures < CONTROL_CREATURES_BELOW:
        strategy = "control"
    elif creatures >= CREATURES_AT_LEAST and curve is not None and curve <= CREATURES_CURVE_AT_MOST:
        strategy = "creatures"
    elif count("ramp") >= BIG_MANA_RAMP and curve is not None and curve >= BIG_MANA_CURVE_AT_LEAST:
        strategy = "big_mana"
    else:
        strategy = "midrange"
    return {"speed": speed, "interaction": interaction, "strategy": strategy}


CONSTRUCTION = ("game_changers", "combos", "fast_mana", "tutors", "interaction", "free_interaction", "draw_engines", "ramp")


def construction(score: dict[str, Any]) -> dict[str, Optional[float]]:
    """A list's counts as the deck Power tab's Construction shows them, its combo odds by turn 6 and its curve."""
    parts = {c["key"]: c for c in score["components"]}
    out: dict[str, Optional[float]] = {key: float(parts[key]["count"]) if key in parts else 0.0 for key in CONSTRUCTION}
    out["combo_odds"] = (parts.get("combos") or {}).get("value")
    out["curve"] = (parts.get("curve") or {}).get("value")
    return out


# A card's one type in the 99, the first that fits: an artifact creature is a creature, an artifact land a land
CARD_TYPES = (("lands", "Land"), ("creatures", "Creature"), ("planeswalkers", "Planeswalker"),
              ("spells", "Instant"), ("spells", "Sorcery"), ("artifacts", "Artifact"), ("enchantments", "Enchantment"))
TYPE_KEYS = ("lands", "creatures", "spells", "artifacts", "enchantments", "planeswalkers")


def card_types(cards: list[DeckCard]) -> dict[str, int]:
    """The 99 by type, the commander left out and a card counted once, by its front face's first type that fits."""
    out = {key: 0 for key in TYPE_KEYS}
    for c in played(cards):
        if c.board == "commander":
            continue
        front = _front(c.type_line)
        key = next((key for key, word in CARD_TYPES if word in front), None)
        if key:
            out[key] += c.quantity
    return out


def synergy(score: dict[str, Any]) -> Optional[float]:
    """The share of the list its commander's page counts as on-theme, 0 to 1."""
    return next((c.get("value") for c in score["components"] if c["key"] == "synergy"), None)


SALTY_KEPT = 12  # a list's saltiest cards kept for its player's saltiest card


def salty_cards(cards: list[DeckCard], salts: dict[str, float]) -> list[dict[str, Any]]:
    """A list's saltiest played cards, saltiest first, with a printing to show."""
    seen: dict[str, dict[str, Any]] = {}
    for c in played(cards):
        salt = salts.get(c.name, 0.0)
        if salt > 0 and c.name not in seen:
            seen[c.name] = {"name": c.name, "salt": salt, "scryfall_id": c.scryfall_id}
    return sorted(seen.values(), key=lambda r: (-r["salt"], r["name"]))[:SALTY_KEPT]
