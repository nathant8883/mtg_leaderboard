"""Deck ratings from the pod's games (openskill Plackett-Luce), with the list score as a head start.

Winner-only ranks: the winner is 1st and everyone else ties for 2nd. Two ratings run side by
side: the composite one starts from the list score, the flat one ("Results") from nothing.
Win chance is the Plackett-Luce first-place probability, never openskill's predict_win.
Expected wins are what an average deck (rated MU_BASE, the pod's average list) would have won
in the deck's seat at each table, so wins against them measure the deck against the meta.
"""
import math
from dataclasses import dataclass, field
from datetime import date
from typing import Literal, Optional

from openskill.models import PlackettLuce

from app.models.match import Match
from app.services.power.scale import stretch

MU_BASE = 25.0
SIGMA_BASE = 25 / 3
BETA = 25 / 6
POINTS_PER_POWER = 3.3  # +1 power vs three settled average decks: 25% → ~31.5% at a 4-player table
PRIOR_SIGMA = 6.5  # the list head start is worth about 8 games (≈ a new deck's sigma after 8 games)
MIN_DECKS = 3

_MODEL = PlackettLuce(mu=MU_BASE, sigma=SIGMA_BASE, beta=BETA)


@dataclass
class DeckRating:
    mu: float
    sigma: float
    flat_mu: float = MU_BASE
    flat_sigma: float = SIGMA_BASE
    games: int = 0
    wins: int = 0
    expected_wins: float = 0.0  # an average deck's wins at the same tables
    expected_variance: float = 0.0  # how far luck alone moves those wins: Σ p(1 − p)
    opponents: dict[str, list[int]] = field(default_factory=dict)  # deck_id → [games, wins, their_wins]
    # Each game against a deck, in order: "win" (this deck won), "loss" (that deck won), "other" (a third deck did)
    meetings: dict[str, list[str]] = field(default_factory=dict)
    # After each game, in order: its date, the composite mu it left and whether this deck won
    steps: list[tuple[date, float, bool]] = field(default_factory=list)


def first_place_probs(ratings: list[tuple[float, float]]) -> list[float]:
    """Each (mu, sigma)'s chance of finishing first: exp(mu_i/c) / Σ exp(mu_j/c), c = sqrt(Σ(σ² + β²))."""
    c = math.sqrt(sum(s * s + BETA * BETA for _, s in ratings))
    top = max(m for m, _ in ratings)
    weights = [math.exp((m - top) / c) for m, _ in ratings]
    total = sum(weights)
    return [w / total for w in weights]


def performance(wins: int, expected: float, variance: float) -> Optional[Literal["over", "under", "even"]]:
    """Over or under the meta when wins are more than one standard deviation of luck from an average
    deck's at the same tables; even otherwise. None before a game."""
    if variance <= 0:
        return None
    z = (wins - expected) / math.sqrt(variance)
    return "over" if z > 1 else "under" if z < -1 else "even"


def raw_power(mu: float, l_ref: float) -> float:
    """A rating as power on the raw scale the list score uses, 1 to 10."""
    return min(10.0, max(1.0, l_ref + (mu - MU_BASE) / POINTS_PER_POWER))


def to_power(mu: float, l_ref: float, start: Optional[float] = None) -> float:
    """A rating as power on the scale people see: the stretched list score it started from (`start`, the
    pod's average list when it has none), moved by what its games did on the raw scale (see scale.py)."""
    start = l_ref if start is None else start
    moved = (l_ref + (mu - MU_BASE) / POINTS_PER_POWER) - start
    return round(min(10.0, max(1.0, stretch(start) + moved)), 1)


def _seats(match: Match) -> list[str]:
    seen: list[str] = []
    for seat in match.players:
        deck_id = seat.deck_id
        if not deck_id or deck_id.startswith("draft-") or deck_id in seen:
            continue
        seen.append(deck_id)
    return seen


def replay(matches: list[Match], list_scores: dict[str, float], l_ref: float) -> dict[str, DeckRating]:
    ratings: dict[str, DeckRating] = {}

    def rating(deck_id: str) -> DeckRating:
        if deck_id not in ratings:
            if deck_id in list_scores:
                mu = MU_BASE + POINTS_PER_POWER * (list_scores[deck_id] - l_ref)
                ratings[deck_id] = DeckRating(mu=mu, sigma=PRIOR_SIGMA)
            else:
                ratings[deck_id] = DeckRating(mu=MU_BASE, sigma=SIGMA_BASE)
        return ratings[deck_id]

    for match in sorted(matches, key=lambda m: (m.match_date, m.created_at)):
        decks = _seats(match)
        if len(decks) < MIN_DECKS or match.winner_deck_id not in decks:
            continue
        winner = match.winner_deck_id
        rows = [rating(d) for d in decks]
        table = [(r.mu, r.sigma) for r in rows]
        for i, row in enumerate(rows):
            # An average deck in this seat, with this deck's uncertainty, against these opponents
            seat = [(MU_BASE, s) if j == i else (m, s) for j, (m, s) in enumerate(table)]
            p = first_place_probs(seat)[i]
            row.expected_wins += p
            row.expected_variance += p * (1 - p)
        ranks = [1 if d == winner else 2 for d in decks]

        composite = _MODEL.rate([[_MODEL.rating(mu=r.mu, sigma=r.sigma)] for r in rows], ranks=ranks)
        flat = _MODEL.rate([[_MODEL.rating(mu=r.flat_mu, sigma=r.flat_sigma)] for r in rows], ranks=ranks)
        for deck_id, row, (new,), (new_flat,) in zip(decks, rows, composite, flat):
            row.mu, row.sigma = new.mu, new.sigma
            row.flat_mu, row.flat_sigma = new_flat.mu, new_flat.sigma
            row.games += 1
            row.wins += deck_id == winner
            row.steps.append((match.match_date, row.mu, deck_id == winner))
            for other in decks:
                if other == deck_id:
                    continue
                record = row.opponents.setdefault(other, [0, 0, 0])
                record[0] += 1
                record[1] += deck_id == winner
                record[2] += other == winner
                row.meetings.setdefault(other, []).append(
                    "win" if deck_id == winner else "loss" if other == winner else "other")
    return ratings
