"""The power scale people see.

The list score and the ratings work on a raw scale where Brackets 1 to 3 crowd into about two points.
`shown` stretches it so each bracket gets an even share of 1 to 10: Bracket 1 is 1–3, Bracket 2 3–5,
Bracket 3 5–7, Bracket 4 7–9 and cEDH 9–10. The knots are the raw scores where the weight fit
(docs/plans/2026-12-09-power-weight-fit.md) puts the boundary between two declared brackets.
Only what is shown is stretched: ratings, sorting and the precon comparison stay on the raw scale.
"""

KNOTS: tuple[tuple[float, float], ...] = (
    (1.0, 1.0),
    (3.52, 3.0),  # Bracket 1 | 2
    (4.32, 5.0),  # Bracket 2 | 3
    (5.39, 7.0),  # Bracket 3 | 4
    (7.98, 9.0),  # Bracket 4 | 5
    (10.0, 10.0),
)


def shown(raw: float) -> float:
    """A raw power or list score on the scale people see, to one decimal."""
    raw = min(KNOTS[-1][0], max(KNOTS[0][0], raw))
    for (x0, y0), (x1, y1) in zip(KNOTS, KNOTS[1:]):
        if raw <= x1:
            return round(y0 + (raw - x0) * (y1 - y0) / (x1 - x0), 1)
    return KNOTS[-1][1]
