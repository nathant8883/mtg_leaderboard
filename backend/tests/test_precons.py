"""The precon baseline: recent Commander precons' list scores, from precons.json."""
from app.services.power import precons
from app.services.power.scale import shown


def deck(score, release_date="2024-05-01", interaction=10, curve=3.4):
    counts = {key: 0 for key in precons.ROW_KEYS}
    counts["interaction"] = interaction
    return {"name": f"Deck {score}", "release_date": release_date, "score": score,
            "average_mana_value": curve, "counts": counts}


def test_build_keeps_recent_precons_and_takes_medians():
    decks = [deck(3.0 + i / 10, interaction=8 + i) for i in range(11)] + [deck(9.0, "2019-01-01")]
    base = precons.build(decks, since="2023-01-01")
    assert len(base.scores) == 11  # the 2019 deck is left out
    assert base.scores == tuple(sorted(base.scores))
    assert base.median == 3.5
    assert base.low < base.median < base.high
    assert base.counts["interaction"] == 13
    assert base.counts["curve"] == 3.4
    assert base.counts["tutors"] == 0


def test_build_needs_two_precons():
    assert precons.build([deck(4.0)]) is None


def test_beats_counts_a_tie_as_half():
    base = precons.build([deck(3.0), deck(4.0), deck(4.0), deck(5.0)])
    assert precons.beats(2.0, base) == 0
    assert precons.beats(4.0, base) == 50
    assert precons.beats(4.5, base) == 75
    assert precons.beats(9.0, base) == 100


def test_against_has_no_beats_without_a_list():
    base = precons.build([deck(3.0), deck(5.0)])
    assert precons.against(None, base)["beats"] is None
    assert precons.against(None, base)["median"] == shown(4.0)
    against = precons.against(6.2, base)  # beats compares raw list scores; what's shown is stretched
    assert against["beats"] == 100 and against["scores"] == [shown(3.0), shown(5.0)]
    assert set(against) == {"median", "low", "high", "scores", "beats", "counts"}


def test_shipped_baseline_sits_in_the_precon_band():
    """The list score was tuned so a precon reads 3.5–4.5; today's precons should land there."""
    base = precons.baseline()
    assert base is not None and len(base.scores) >= 80
    assert 3.5 <= base.median <= 4.5
    assert base.low >= 3.0 and base.high <= 5.5
    assert set(precons.ROW_KEYS) <= set(base.counts) and "curve" in base.counts
