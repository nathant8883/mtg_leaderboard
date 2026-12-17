"""Response model for Everyone (app/routers/everyone.py): what the whole of Pod Pal plays.

Rates, shares and averages only. No player, deck or pod names, and no counts.
"""
from typing import Literal

from app.schemas.base import ApiModel

ManaLetter = Literal["W", "U", "B", "R", "G"]


class EveryoneCommander(ApiModel):
    name: str
    image_url: str | None  # art crop
    colors: list[str]  # W U B R G order
    win_rate: float  # 0 to 100, one decimal


class EveryoneColor(ApiModel):
    color: ManaLetter
    win_rate: float | None  # 0 to 100, one decimal; null when no seat had the colour
    share: float  # of the colour mix, 0 to 100, one decimal


class EveryoneBracket(ApiModel):
    bracket: int  # 1 to 5
    share: float  # of the decks played that have a list with a bracket, 0 to 100, one decimal


class EveryoneResponse(ApiModel):
    average_minutes: int | None
    first_seat_win_rate: float | None  # 0 to 100, one decimal
    average_table: float | None  # players per game, one decimal
    commanders: list[EveryoneCommander]  # most played first, at most 10
    colors: list[EveryoneColor]  # W U B R G
    brackets: list[EveryoneBracket]  # 1 to 5
