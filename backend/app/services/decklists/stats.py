"""Deck stats for the Stats tab: mana value curve by colour, mana cost pips, mana production, card types.

Counts only the commander(s) and the main deck: maybe- and sideboards stay out.
"""
import re
from collections import Counter
from typing import Any, Iterable, Optional

from app.models.decklist import DeckCard

PLAYED_BOARDS = {"commander", "mainboard"}
COLORS = ["W", "U", "B", "R", "G"]
TYPES = ["Creature", "Planeswalker", "Battle", "Instant", "Sorcery", "Artifact", "Enchantment", "Land"]
_SYMBOL = re.compile(r"\{([^}]+)\}")


def played(cards: Iterable[DeckCard]) -> list[DeckCard]:
    return [c for c in cards if c.board in PLAYED_BOARDS]


def front_type(card: DeckCard) -> str:
    return (card.type_line or "").split("//")[0]


def is_land(card: DeckCard) -> bool:
    return "Land" in front_type(card)


def average_mana_value(deck: Iterable[DeckCard]) -> tuple[Optional[float], int]:
    """The average mana value of the spells (not lands, not the commander) and how many there are."""
    spells = [c for c in deck if not (is_land(c) or c.board == "commander")]
    count = sum(c.quantity for c in spells)
    total = sum((c.mana_value or 0) * c.quantity for c in spells)
    return (total / count if count else None), count


def curve_colour(card: DeckCard) -> str:
    """W/U/B/R/G for one colour, M for several, C for none."""
    colors = card.colors or []
    if len(colors) > 1:
        return "M"
    return colors[0] if colors else "C"


def pips(mana_cost: str | None) -> Counter:
    """Coloured pips in a cost (front face only), plus generic and colourless.

    Hybrid {W/U} counts half to each; Phyrexian {G/P} counts as G.
    """
    found: Counter = Counter()
    if not mana_cost:
        return found
    front = mana_cost.split(" // ")[0]
    for symbol in _SYMBOL.findall(front):
        if symbol.isdigit():
            found["generic"] += int(symbol)
            continue
        if symbol == "C":
            found["C"] += 1
            continue
        parts = [p for p in symbol.split("/") if p in COLORS]
        if not parts:
            continue
        for part in parts:
            found[part] += 1 / len(parts)
    return found


def deck_stats(cards: Iterable[DeckCard]) -> dict[str, Any]:
    deck = played(cards)
    curve: dict[int, Counter] = {}
    total_mv = 0.0
    nonland = 0
    cost_pips: Counter = Counter()
    production: Counter = Counter()
    producers = 0
    types: Counter = Counter()
    for card in deck:
        qty = card.quantity
        front = front_type(card)
        for t in TYPES:
            if t in front:
                types[t] += qty
        for color, n in pips(card.mana_cost).items():
            cost_pips[color] += n * qty
        if card.produced_mana:
            producers += qty
            for color in card.produced_mana:
                production[color] += qty
        if is_land(card) or card.board == "commander":
            continue
        mv = int(card.mana_value or 0)
        bucket = curve.setdefault(min(mv, 7), Counter())
        bucket[curve_colour(card)] += qty
        total_mv += (card.mana_value or 0) * qty
        nonland += qty
    order = COLORS + ["M", "C"]
    return {
        "card_count": sum(c.quantity for c in deck),
        "curve": [
            {"mana_value": mv, **{k: curve.get(mv, Counter()).get(k, 0) for k in order}}
            for mv in range(0, 8)
        ],
        "average_mana_value": round(average_mana_value(deck)[0] or 0, 2),
        "total_mana_value": round(total_mv, 2),
        "nonland_count": nonland,
        "pips": {k: round(cost_pips.get(k, 0), 1) for k in COLORS + ["C", "generic"]},
        "production": {k: production.get(k, 0) for k in COLORS + ["C"]},
        "producer_count": producers,
        "types": {t: types.get(t, 0) for t in TYPES},
    }
