"""The power scale people see: each bracket gets an even share of 1 to 10."""
import pytest

from app.services.power.scale import KNOTS, shown


@pytest.mark.parametrize("raw,seen", [(1.0, 1.0), (3.52, 3.0), (4.32, 5.0), (5.39, 7.0), (7.98, 9.0), (10.0, 10.0)])
def test_bracket_boundaries_land_on_even_steps(raw, seen):
    assert shown(raw) == seen


def test_between_knots_is_a_straight_line():
    assert shown((4.32 + 5.39) / 2) == 6.0


def test_out_of_range_is_held_to_one_and_ten():
    assert shown(0.2) == 1.0 and shown(12.0) == 10.0


def test_order_is_kept():
    raws = [1 + i * 0.05 for i in range(181)]
    seen = [shown(r) for r in raws]
    assert seen == sorted(seen)
    assert all(x0 < x1 and y0 < y1 for (x0, y0), (x1, y1) in zip(KNOTS, KNOTS[1:]))


def test_brackets_two_and_three_get_four_points():
    assert shown(5.39) - shown(3.52) == pytest.approx(4.0)
