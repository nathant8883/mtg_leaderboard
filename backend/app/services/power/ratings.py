"""Deck ratings from the pod's games (openskill Plackett-Luce), with the list score as a head start.

Winner-only ranks: the winner is 1st and everyone else ties for 2nd. Two ratings run side by
side: the composite one starts from the list score, the flat one ("Results") from nothing.
In the composite rating each seat is a team of its pilot and its deck: openskill adds their mu and
sigma² and moves each by its own share of the sigma², so a deck's mu counts only what its games
show beyond its pilot's skill. The flat rating stays deck only.
Win chance is the Plackett-Luce first-place probability, never openskill's predict_win.
Expected wins are what an average deck (rated MU_BASE, the pod's average list) would have won
in the deck's seat at each table, in the same pilot's hands, so wins against them measure the
deck, not its pilot, against the meta.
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
# A pilot's skill starts at 0 (an average pilot) with a sigma of 3 power points. The read-only experiment on
# the pod's games (2026-12-10) found pilot + deck teams predict games clearly better than decks alone, best at
# this prior among those tried; a wider one predicts about as well but hands the pilot more of each deck's results.
# A sigma of 0 would not mean "no pilot": openskill adds tau² to every sigma before rating, so it would still drift.
PLAYER_SIGMA = 3 * POINTS_PER_POWER

_MODEL = PlackettLuce(mu=MU_BASE, sigma=SIGMA_BASE, beta=BETA)


@dataclass
class DeckRating:
    mu: float
    sigma: float
    flat_mu: float = MU_BASE
    flat_sigma: float = SIGMA_BASE
    games: int = 0
    wins: int = 0
    expected_wins: float = 0.0  # an average deck's wins at the same tables, in the same pilot's hands
    expected_variance: float = 0.0  # how far luck alone moves those wins: Σ p(1 − p)
    opponents: dict[str, list[int]] = field(default_factory=dict)  # deck_id → [games, wins, their_wins]
    # Each game against a deck, in order: "win" (this deck won), "loss" (that deck won), "other" (a third deck did)
    meetings: dict[str, list[str]] = field(default_factory=dict)
    # After each game, in order: its date, the deck's composite mu it left (its pilot's not added) and whether it won
    steps: list[tuple[date, float, bool]] = field(default_factory=list)


@dataclass
class PlayerRating:
    """A pilot's skill in the composite rating: mu on top of the deck's, 0 for an average pilot."""
    mu: float = 0.0
    sigma: float = PLAYER_SIGMA
    games: int = 0


@dataclass
class Ratings:
    decks: dict[str, DeckRating]
    players: dict[str, PlayerRating]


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


def _seats(match: Match) -> list[tuple[str, str]]:
    """Each deck at the table once, in seat order, with the player in its first seat."""
    seen: dict[str, str] = {}
    for seat in match.players:
        deck_id = seat.deck_id
        if not deck_id or deck_id.startswith("draft-") or deck_id in seen:
            continue
        seen[deck_id] = seat.player_id
    return list(seen.items())


def replay(matches: list[Match], list_scores: dict[str, float], l_ref: float) -> Ratings:
    """Every deck's ratings and every pilot's skill from the games, in date order."""
    ratings: dict[str, DeckRating] = {}
    players: dict[str, PlayerRating] = {}

    def rating(deck_id: str) -> DeckRating:
        if deck_id not in ratings:
            if deck_id in list_scores:
                mu = MU_BASE + POINTS_PER_POWER * (list_scores[deck_id] - l_ref)
                ratings[deck_id] = DeckRating(mu=mu, sigma=PRIOR_SIGMA)
            else:
                ratings[deck_id] = DeckRating(mu=MU_BASE, sigma=SIGMA_BASE)
        return ratings[deck_id]

    def player(player_id: str) -> PlayerRating:
        if player_id not in players:
            players[player_id] = PlayerRating()
        return players[player_id]

    for match in sorted(matches, key=lambda m: (m.match_date, m.created_at)):
        seats = _seats(match)
        decks = [deck_id for deck_id, _ in seats]
        if len(decks) < MIN_DECKS or match.winner_deck_id not in decks:
            continue
        winner = match.winner_deck_id
        rows = [rating(d) for d in decks]
        pilots = [player(p) for _, p in seats]
        # Each seat as a team: the pilot's mu and sigma² added to the deck's
        table = [(p.mu + r.mu, math.sqrt(p.sigma ** 2 + r.sigma ** 2)) for p, r in zip(pilots, rows)]
        for i, (row, pilot) in enumerate(zip(rows, pilots)):
            # An average deck in this seat, in this pilot's hands, with the seat's uncertainty, against these
            # opponents: what the pilot brings isn't counted for the deck
            seat = [(pilot.mu + MU_BASE, s) if j == i else (m, s) for j, (m, s) in enumerate(table)]
            p = first_place_probs(seat)[i]
            row.expected_wins += p
            row.expected_variance += p * (1 - p)
        ranks = [1 if d == winner else 2 for d in decks]

        composite = _MODEL.rate([[_MODEL.rating(mu=p.mu, sigma=p.sigma), _MODEL.rating(mu=r.mu, sigma=r.sigma)]
                                 for p, r in zip(pilots, rows)], ranks=ranks)
        # The flat rating ("Results" and Deck tiers) stays deck only: what the deck did, its pilot included
        flat = _MODEL.rate([[_MODEL.rating(mu=r.flat_mu, sigma=r.flat_sigma)] for r in rows], ranks=ranks)
        for deck_id, row, pilot, (new_pilot, new), (new_flat,) in zip(decks, rows, pilots, composite, flat):
            pilot.mu, pilot.sigma = new_pilot.mu, new_pilot.sigma
            pilot.games += 1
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
    return Ratings(decks=ratings, players=players)
