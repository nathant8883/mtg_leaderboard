"""The precon baseline: recent Commander precons, scored the way a linked list is.

`precons.json` beside this file is written by `scripts/precon_scores.py` (MTGJSON's lists,
Scryfall's cards, Spellbook's brackets). The Power tab sets a deck's list against these decks,
and its bars and the rankings mark where a precon sits.
"""
import json
from dataclasses import dataclass, field
from functools import lru_cache
from pathlib import Path
from statistics import median, quantiles
from typing import Any, Optional

from app.services.power.scale import shown

DATA_FILE = Path(__file__).with_name("precons.json")
# Today's precons: they reach higher than older ones (90th percentile 4.9 against 4.3 before 2023)
PRECONS_SINCE = "2023-01-01"
# The Construction rows the precons are counted on; "curve" is the average mana value
ROW_KEYS = ("game_changers", "combos", "fast_mana", "tutors", "interaction", "free_interaction",
            "draw_engines", "ramp", "mass_land_denial", "extra_turns")


@dataclass(frozen=True)
class Baseline:
    scores: tuple[float, ...]  # every precon's list score, lowest first
    median: float
    low: float  # 10th percentile: below it a list is weaker than nearly every precon
    high: float  # 90th percentile: above it a list is stronger than nearly every precon
    # median per Construction row; "curve" the average mana value, "synergy" a fraction, "mana_base" 0–10
    counts: dict[str, float] = field(default_factory=dict)


def build(decks: list[dict[str, Any]], since: str = PRECONS_SINCE) -> Optional[Baseline]:
    kept = [d for d in decks if d.get("release_date", "") >= since and d.get("score") is not None]
    if len(kept) < 2:
        return None
    scores = tuple(sorted(float(d["score"]) for d in kept))
    tenths = quantiles(scores, n=10)
    counts = {key: float(median(d["counts"].get(key, 0) for d in kept)) for key in ROW_KEYS}
    curves = [d["average_mana_value"] for d in kept if d.get("average_mana_value") is not None]
    if curves:
        counts["curve"] = round(float(median(curves)), 2)
    for key, digits in (("synergy", 3), ("mana_base", 1)):
        known = [d[key] for d in kept if d.get(key) is not None]
        if known:
            counts[key] = round(float(median(known)), digits)
    return Baseline(scores=scores, median=round(float(median(scores)), 1), low=round(tenths[0], 1),
                    high=round(tenths[-1], 1), counts=counts)


@lru_cache(maxsize=1)
def baseline() -> Optional[Baseline]:
    if not DATA_FILE.exists():
        return None
    return build(json.loads(DATA_FILE.read_text())["decks"])


def beats(score: float, base: Baseline) -> int:
    """The share of precons this list score is above, in percent; a tie counts half."""
    below = sum(1 for s in base.scores if s < score)
    level = sum(1 for s in base.scores if s == score)
    return round((below + level / 2) / len(base.scores) * 100)


def against(list_score: Optional[float], base: Optional[Baseline] = None) -> Optional[dict[str, Any]]:
    """The precons for the Power tab: the median marks its bars; `beats` is null without a list."""
    base = base or baseline()
    if base is None:
        return None
    return {"median": shown(base.median), "low": shown(base.low), "high": shown(base.high),
            "scores": [shown(s) for s in base.scores],
            "beats": beats(list_score, base) if list_score is not None else None, "counts": dict(base.counts)}


def marker(base: Optional[Baseline] = None) -> Optional[dict[str, Any]]:
    """Where a precon sits, for the rankings."""
    base = base or baseline()
    if base is None:
        return None
    return {"median": shown(base.median), "low": shown(base.low), "high": shown(base.high)}
