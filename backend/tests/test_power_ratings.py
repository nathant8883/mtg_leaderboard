"""Deck ratings: one Plackett-Luce rating per deck with the list score as its head start, each seat a team of its
pilot and its deck."""
from datetime import date, datetime, timedelta
from itertools import count

import pytest

from app.models.match import Match, MatchPlayer
from app.services.power.ratings import (
    BETA, MU_BASE, PLAYER_SIGMA, POINTS_PER_POWER, first_place_probs, performance, raw_power, replay, to_power)
from app.services.power.scale import shown

_seq = count()


def game(decks: list[str], winner: str, day: int | None = None, pilots: dict[str, str] | None = None) -> Match:
    """A game between `decks` (one seat each), won by `winner`, on its own day. Deck d's pilot is "p-d" unless
    `pilots` names another."""
    n = next(_seq)
    day = n if day is None else day
    pilots = pilots or {}
    players = [MatchPlayer(player_id=pilots.get(d, f"p-{d}"), player_name=d, deck_id=d, deck_name=d,
                           is_winner=d == winner)
               for d in decks]
    return Match.model_construct(
        players=players, winner_player_id=f"p-{winner}", winner_deck_id=winner,
        match_date=date(2026, 1, 1) + timedelta(days=day), created_at=datetime(2026, 1, 1) + timedelta(seconds=n))


def test_points_per_power_calibration():
    probs = first_place_probs([(MU_BASE + POINTS_PER_POWER, 3.0), (MU_BASE, 3.0), (MU_BASE, 3.0), (MU_BASE, 3.0)])
    assert probs[0] == pytest.approx(0.315, abs=0.01)
    assert sum(probs) == pytest.approx(1.0)


def test_no_50_percent_ceiling():
    probs = first_place_probs([(MU_BASE + 30, 1.0), (MU_BASE, 1.0), (MU_BASE, 1.0), (MU_BASE, 1.0)])
    assert probs[0] > 0.9


def test_first_place_formula():
    import math
    ratings = [(30.0, 2.0), (25.0, 4.0), (20.0, 6.0)]
    c = math.sqrt(sum(s * s + BETA * BETA for _, s in ratings))
    expected = [math.exp(m / c) for m, _ in ratings]
    assert first_place_probs(ratings) == pytest.approx([e / sum(expected) for e in expected])


def test_zero_games_power_equals_list():
    mu0 = MU_BASE + POINTS_PER_POWER * (8.0 - 5.0)
    assert raw_power(mu0, 5.0) == pytest.approx(8.0)
    assert to_power(mu0, 5.0, start=8.0) == shown(8.0)
    assert to_power(MU_BASE + 100, 5.0) == 10.0
    assert to_power(MU_BASE - 100, 5.0) == 1.0


def test_results_move_power_without_the_stretch():
    # A deck listed at 4.4 that games put one raw point up shows one point above its stretched list score
    start = 4.4
    mu = MU_BASE + POINTS_PER_POWER * (start - 5.0) + POINTS_PER_POWER * 1.0
    assert to_power(mu, 5.0, start=start) == round(shown(start) + 1.0, 1)
    # Without a list it starts from the pod's average
    assert to_power(MU_BASE + POINTS_PER_POWER * 0.5, 4.3) == round(shown(4.3) + 0.5, 1)


def _season_of(n_games: int, wins_on: set[int]) -> list[Match]:
    matches = []
    for i in range(1, n_games + 1):
        others = [f"fresh-{i}-{k}" for k in range(3)]
        winner = "star" if i in wins_on else others[0]
        matches.append(game(["star", *others], winner))
    return matches


def _seat_power(rated, deck: str) -> float:
    """The seat, pilot and deck together, as raw power."""
    return raw_power(rated.players[f"p-{deck}"].mu + rated.decks[deck].mu, 5.0)


def test_list_head_start_worth_about_8_games():
    # Average results at the table: the seat comes halfway down from its list in 8 games and to the results in 40
    eight = replay(_season_of(8, {4, 8}), {"star": 8.0}, 5.0)
    assert _seat_power(eight, "star") == pytest.approx(6.5, abs=0.75)

    forty = replay(_season_of(40, {i for i in range(1, 41) if i % 4 == 0}), {"star": 8.0}, 5.0)
    assert _seat_power(forty, "star") == pytest.approx(5.0, abs=0.75)
    # With one pilot the games can't tell pilot from deck: each takes its sigma²'s share of the fall
    assert forty.players["p-star"].mu < 0 and raw_power(forty.decks["star"].mu, 5.0) < 8.0


def test_list_prior_starts_composite_but_not_flat():
    ratings = replay([game(["a", "b", "c"], "b")], {"a": 8.0}, 5.0).decks
    assert ratings["a"].games == 1
    # Composite started high (list 8.0) and stays above the flat rating that started at MU_BASE.
    assert ratings["a"].mu > ratings["a"].flat_mu
    assert ratings["a"].sigma < ratings["a"].flat_sigma


def test_draft_winner_game_skipped():
    m = game(["a", "b", "draft-xyz"], "draft-xyz")
    assert replay([m], {}, 5.0).decks == {}


def test_seat_without_deck_does_not_count():
    m = game(["a", "b", "c", ""], "a")
    ratings = replay([m], {}, 5.0).decks
    assert set(ratings) == {"a", "b", "c"}


def test_two_deck_game_skipped():
    assert replay([game(["a", "b"], "a")], {}, 5.0).decks == {}


def test_draft_seat_leaving_two_decks_skips_game():
    assert replay([game(["a", "b", "draft-1"], "a")], {}, 5.0).decks == {}


def test_expected_wins_are_an_average_decks_at_the_same_tables():
    # The deck's own strength doesn't raise what it is expected to win: an average deck takes its seat
    strong_list = replay([game(["a", "b", "c", "d"], "b")], {"a": 9.0}, 5.0).decks
    assert strong_list["a"].expected_wins == pytest.approx(0.25)
    # Stronger opponents lower it
    strong_table = replay([game(["a", "b", "c", "d"], "a")], {"b": 9.0, "c": 9.0, "d": 9.0}, 5.0).decks
    assert strong_table["a"].expected_wins < 0.25
    # A five-deck table of equals: a fifth
    assert replay([game(["a", "b", "c", "d", "e"], "e")], {}, 5.0).decks["a"].expected_wins == pytest.approx(0.2)


def test_games_and_wins_add_up():
    matches = [game(["a", "b", "c", "d"], "a"), game(["a", "b", "c"], "c"), game(["b", "c", "d"], "d"),
               game(["a", "b"], "a"), game(["a", "c", "d", "e", "f"], "f")]
    ratings = replay(matches, {"a": 7.0, "c": 4.0}, 5.5).decks
    assert sum(r.games for r in ratings.values()) == 4 + 3 + 3 + 5
    assert sum(r.wins for r in ratings.values()) == 4


def test_games_are_taken_in_date_order():
    late = game(["a", "b", "c"], "a", day=10)
    early = game(["a", "b", "c"], "b", day=1)
    forward = replay([early, late], {}, 5.0).decks
    backward = replay([late, early], {}, 5.0).decks
    assert forward["a"].mu == pytest.approx(backward["a"].mu)
    assert forward["a"].expected_wins == pytest.approx(backward["a"].expected_wins)


def test_opponent_records():
    matches = [game(["a", "b", "c"], "a"), game(["a", "b", "d"], "b"), game(["a", "c", "d"], "d")]
    ratings = replay(matches, {}, 5.0).decks
    a = ratings["a"].opponents
    assert a["b"] == [2, 1, 1]
    assert a["c"] == [2, 1, 0]
    assert a["d"] == [2, 0, 1]
    assert ratings["b"].opponents["a"] == [2, 1, 1]


def test_meetings_keep_each_game_in_order():
    matches = [game(["a", "b", "c"], "a"), game(["a", "b", "d"], "b"), game(["a", "b", "c"], "c")]
    ratings = replay(matches, {}, 5.0).decks
    assert ratings["a"].meetings["b"] == ["win", "loss", "other"]
    assert ratings["b"].meetings["a"] == ["loss", "win", "other"]
    assert ratings["a"].meetings["d"] == ["other"]


def test_steps_follow_the_composite_rating_game_by_game():
    matches = [game(["a", "b", "c"], "b"), game(["a", "b", "c"], "a"), game(["a", "c", "d"], "a")]
    ratings = replay(matches, {"a": 6.0}, 5.0).decks
    steps = ratings["a"].steps
    assert [won for _, _, won in steps] == [False, True, True]
    assert [day for day, _, _ in steps] == sorted(m.match_date for m in matches)
    assert steps[0][1] < MU_BASE + POINTS_PER_POWER * 1.0 < steps[1][1] < steps[2][1]
    assert steps[-1][1] == ratings["a"].mu
    # A game that doesn't count leaves no step
    assert len(replay(matches + [game(["a", "b"], "a")], {"a": 6.0}, 5.0).decks["a"].steps) == 3


def test_same_deck_twice_in_a_game_counts_once():
    m = game(["a", "a", "b", "c"], "a")
    ratings = replay([m], {}, 5.0).decks
    assert ratings["a"].games == 1 and ratings["a"].wins == 1


def test_winner_seat_without_deck_skips_game():
    m = game(["a", "b", "c", ""], "")
    assert replay([m], {}, 5.0).decks == {}


def test_performance_needs_more_than_a_standard_deviation_of_luck():
    # Ten even four-deck games: an average deck wins 2.5, give or take √(10 × 0.25 × 0.75) ≈ 1.37
    assert performance(4, 2.5, 1.875) == "over"
    assert performance(3, 2.5, 1.875) == "even"
    assert performance(1, 2.5, 1.875) == "under"
    assert performance(0, 0.0, 0.0) is None


def test_expected_variance_adds_up_per_game():
    # Fresh opponents and a fresh pilot each time, so an average deck's chance is a quarter in both games
    ratings = replay([game(["a", "b", "c", "d"], "a"), game(["a", "e", "f", "g"], "e", pilots={"a": "p-new"})],
                     {}, 5.0).decks
    assert ratings["a"].expected_variance == pytest.approx(2 * 0.25 * 0.75)


def _pilot_wins(n: int) -> list[Match]:
    """Pilot "p-ace" wins n games, each with a fresh deck against fresh decks and pilots."""
    return [game([f"ace-{i}", f"x-{i}", f"y-{i}", f"z-{i}"], f"ace-{i}", pilots={f"ace-{i}": "p-ace"})
            for i in range(n)]


def test_pilots_start_average_and_wins_raise_their_skill():
    rated = replay(_pilot_wins(5), {}, 5.0)
    ace = rated.players["p-ace"]
    assert ace.games == 5 and ace.mu > 0 and ace.sigma < PLAYER_SIGMA
    assert rated.players["p-x-0"].mu < 0 and rated.players["p-x-0"].games == 1
    # Each deck took only its share of the pilot's win
    assert 0 < rated.decks["ace-4"].mu - MU_BASE < ace.mu


def test_a_strong_pilot_takes_credit_from_the_deck():
    # The same deck and results, once in a known winner's hands and once in a new pilot's
    known = replay(_pilot_wins(6) + [game(["deck", "b", "c", "d"], "deck", pilots={"deck": "p-ace"})], {}, 5.0)
    known = known.decks["deck"]
    fresh = replay([game(["deck", "b", "c", "d"], "deck")], {}, 5.0).decks["deck"]
    assert known.wins == fresh.wins == 1
    assert known.mu < fresh.mu


def test_expected_wins_put_an_average_deck_in_the_same_pilots_hands():
    # A known winner's average deck is expected to win more than a quarter at a table of equals
    rated = replay(_pilot_wins(6) + [game(["deck", "b", "c", "d"], "b", pilots={"deck": "p-ace"})], {}, 5.0)
    assert rated.decks["deck"].expected_wins > 0.25


def test_draft_seats_leave_their_pilot_out():
    rated = replay([game(["a", "b", "c", "draft-1"], "a")], {}, 5.0)
    assert set(rated.players) == {"p-a", "p-b", "p-c"}


def test_the_flat_rating_ignores_the_pilot():
    alone = replay([game(["a", "b", "c"], "a")], {}, 5.0).decks["a"]
    after_wins = replay(_pilot_wins(6) + [game(["a", "b", "c"], "a", pilots={"a": "p-ace"})], {}, 5.0).decks["a"]
    assert after_wins.flat_mu == pytest.approx(alone.flat_mu)
    assert after_wins.flat_sigma == pytest.approx(alone.flat_sigma)
