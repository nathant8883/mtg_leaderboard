"""The mana base: whether the list can cast its spells, 0–1, from the stored list alone.

Three parts, each 0–1, from Frank Karsten's numbers for 99-card Commander decks:

- **Lands** against Karsten's land-count regression (Frank Karsten, "How Many Lands Do You Need in
  Your Deck? An Updated Analysis", TCGplayer Infinite, 29 July 2022):
  lands = 31.42 + 3.13 × average mana value − 0.28 × cheap card draw or mana ramp spells,
  with a land/spell modal double-faced card counted as 0.38 of a land (his non-mythic figure;
  the list keeps no rarity) and his own text definitions of "cheap card draw" and "cheap mana
  ramp" (mana value 2 or less). The regression's error is 2.75 lands: a list short by that much
  or less gets full marks, and none at three times that (8.25 short). More lands than the
  formula asks for costs nothing here; the other components already see the spells they replace.
- **Coloured sources** against Karsten's 99-card table (Frank Karsten, "How Many Sources Do You
  Need to Consistently Cast Your Spells? A 2022 Update", TCGplayer Infinite, 2 August 2022),
  which counts Commander's free mulligan and free first draw: a 1CC spell wants 28 sources of
  its colour, a 2C spell 18, and so on (`KARSTEN_99`). As he advises, a gold spell wants one more
  source of each colour, a one-drop counts only lands that enter untapped (a conditional tapland
  as three-quarters), and every other spell counts every land that makes the colour, a fetch
  for its basic type, a choice-of-one land (Evolving Wilds, a Pathway) as two-thirds in a deck
  of three or more colours, and a land/spell MDFC as 0.8. Nonland sources of mana value 2 or
  less count as he counts them: a mana dork as half a source for spells of mana value 2 or
  more, and a mana rock (or aura) or a ramp spell that puts a land onto the battlefield as
  three-quarters for spells of mana value 3 or more. Card draw and scry are left out. Hybrid and
  Phyrexian pips are left out too: they can be paid another way. Each spell with a coloured pip (the commander too) scores the share of the sources
  it wants that the deck has, its worst colour deciding, at most 1; this part is their average,
  one per copy, with full marks at 100% and none at 60%.
- **Untapped**: the share of lands that enter untapped, a conditional tapland (shock, check,
  fast or slow land, Fabled Passage) counting as a quarter of a tapland, as Karsten counts them.
  Full marks at 88% untapped and none at 40%, so that Karsten's limits for 60-card decks scale
  onto the line: three taplands in 25 lands (aggro) score full, nine in 25 (midrange) score half.

mana = 0.4 × lands + 0.4 × coloured sources + 0.2 × untapped.
"""
import re
from typing import Any, Iterable, Optional

from app.models.decklist import DeckCard
from app.services.decklists.stats import average_mana_value, front_type, is_land, played

COLOURS = ("W", "U", "B", "R", "G", "C")
BASIC_TYPES = {"plains": "W", "island": "U", "swamp": "B", "mountain": "R", "forest": "G"}

# Karsten's 2022 table, 99-card column: (pips of one colour, mana value) → sources of that colour
KARSTEN_99 = {
    (1, 1): 19, (1, 2): 19, (1, 3): 18, (1, 4): 16, (1, 5): 15, (1, 6): 14,
    (2, 2): 30, (2, 3): 28, (2, 4): 26, (2, 5): 23, (2, 6): 22, (2, 7): 20,
    (3, 3): 36, (3, 4): 33, (3, 5): 30, (3, 6): 28, (3, 7): 26,
    (4, 4): 39, (4, 5): 36,
}
GOLD_EXTRA = 1  # a spell of two or more colours wants one more source of each

LAND_INTERCEPT = 31.42
LAND_PER_MANA_VALUE = 3.13
LAND_PER_CHEAP_SPELL = 0.28
LAND_ERROR = 2.75  # the regression's root mean square error, in lands
MDFC_LAND = 0.38  # a non-mythic land/spell MDFC, as a land
MDFC_SOURCE = 0.8  # the same card, as a coloured source
DORK_SOURCE = 0.5  # a mana creature of mana value 2 or less, for spells of mana value 2 or more
ROCK_SOURCE = 0.75  # a mana rock or land ramp of mana value 2 or less, for spells of mana value 3 or more
CHOICE_SOURCE = 2 / 3  # a land that gives one of several colours, in a deck of three or more
CONDITIONAL_TAPLAND = 0.25
SOURCES_NONE = 0.6  # average share of wanted sources that scores nothing
UNTAPPED_FULL = 0.88
UNTAPPED_NONE = 0.40
WEIGHTS = {"lands": 0.4, "sources": 0.4, "untapped": 0.2}

_SYMBOL = re.compile(r"\{([^}]+)\}")
_DRAW = ("draw a card", "draw two cards", "draw three cards", "draws cards", "draws two cards", "draws three cards")
_ONE_MANA_CYCLING = re.compile(r"cycling \{[1wubrgc]\}(?!\{)")
_TAPPED = re.compile(r"enters( the battlefield)? tapped|onto the battlefield tapped")
_CONDITIONAL = re.compile(r"unless|if you don't|untap that land|untap it")


def _clamp(value: float) -> float:
    return min(max(value, 0.0), 1.0)


def _text(card: DeckCard, face: int = 0) -> str:
    faces = (card.oracle_text or "").lower().split("\n//\n")
    return faces[face] if face < len(faces) else ""


def _is_creature(card: DeckCard) -> bool:
    return "Creature" in front_type(card)


def cheap_draw(card: DeckCard) -> bool:
    """Karsten's "cheap card draw spell"."""
    if is_land(card) or (card.mana_value or 0) > 2:
        return False
    text = (card.oracle_text or "").lower()
    if any(d in text for d in _DRAW) and not any(x in text for x in ("{4}", "blood token", "investigate")):
        if not _is_creature(card) or ("when" in text and "enters" in text):
            return True
    if not _is_creature(card) and all(w in text for w in ("look", "library", "put", "your hand")) \
            and "pay " not in text and "pays" not in text:
        return True
    return bool(_ONE_MANA_CYCLING.search(text))


def cheap_ramp(card: DeckCard) -> bool:
    """Karsten's "cheap mana ramp spell"."""
    if is_land(card) or (card.mana_value or 0) > 2 or cheap_draw(card):
        return False
    text = (card.oracle_text or "").lower()
    if "add " in text and not any(x in text for x in ("add its ability", "add a lore counter")) \
            and not (_is_creature(card) and "dies" in text):
        return True
    if "search" in text and "your library" in text and ("land" in text or "basic" in text) and "sacrifice" not in text:
        return True
    return ("enchanted land is tapped" in text and "adds an additional" in text) \
        or ("put a creature card with" in text and "from your hand onto the battlefield" in text)


def is_land_back(card: DeckCard) -> bool:
    """A modal double-faced card with a spell on the front and a land on the back."""
    faces = (card.type_line or "").split("//")
    return card.layout == "modal_dfc" and len(faces) > 1 and "Land" in faces[1] and "Land" not in faces[0]


def tapped(card: DeckCard) -> float:
    """How much of a tapland a land is: 1, a quarter for a conditional one, 0."""
    text = _text(card)
    if not _TAPPED.search(text):
        return 0.0
    return CONDITIONAL_TAPLAND if _CONDITIONAL.search(text) else 1.0


def pure_pips(mana_cost: Optional[str]) -> tuple[dict[str, int], int]:
    """Pips of each single colour (and {C}) on the front face, and the cost's mana value with X as 0."""
    pips: dict[str, int] = {}
    total = 0
    for symbol in _SYMBOL.findall((mana_cost or "").split(" // ")[0]):
        if symbol.isdigit():
            total += int(symbol)
        elif symbol in COLOURS:
            pips[symbol] = pips.get(symbol, 0) + 1
            total += 1
        elif symbol not in ("X", "Y", "Z"):
            total += 1  # hybrid, Phyrexian, snow: one mana that needn't be this colour
    return pips, total


def sources_wanted(pips: int, mana_value: int) -> int:
    """Karsten's 99-card figure, the nearest cell for costs past the table's edge."""
    pips = min(max(pips, 1), 4)
    cells = sorted(mv for p, mv in KARSTEN_99 if p == pips)
    return KARSTEN_99[(pips, min(max(mana_value, cells[0]), cells[-1]))]


def _land_colours(card: DeckCard, deck_colours: set[str]) -> tuple[set[str], float]:
    """The colours a land gives and how much of a source it is for each."""
    many = len(deck_colours - {"C"}) >= 3
    produced = set(card.produced_mana) & set(COLOURS)
    pathway = card.layout == "modal_dfc" and "Land" in (card.type_line or "").split("//")[-1]
    if produced:
        return produced, CHOICE_SOURCE if pathway and many and len(produced) > 1 else 1.0
    text = _text(card)
    if "search your library for" not in text:
        return set(), 0.0
    named = {colour for word, colour in BASIC_TYPES.items() if word in text}
    if named:
        return named, 1.0
    if "basic land" in text or "land card" in text:  # Evolving Wilds, Fabled Passage, Prismatic Vista
        return deck_colours - {"C"}, CHOICE_SOURCE if many else 1.0
    return set(), 0.0


def _ramp_colours(card: DeckCard, deck_colours: set[str]) -> set[str]:
    """The colours a cheap noncreature spell adds or fetches onto the battlefield."""
    produced = set(card.produced_mana) & set(COLOURS)
    if produced:
        return produced
    text = _text(card)
    if not ("search your library for" in text and "onto the battlefield" in text and "land" in text):
        return set()
    named = {colour for word, colour in BASIC_TYPES.items() if word in text}
    return named or deck_colours - {"C"}


def mana_base(cards: Iterable[DeckCard]) -> Optional[dict[str, Any]]:
    """The mana base and its parts (see the module's docstring); None without a land or a spell."""
    deck = played(cards)
    commanders = [c for c in deck if c.board == "commander"]
    deck_colours = {x for c in (commanders or deck) for x in c.color_identity}
    lands = [c for c in deck if is_land(c)]
    spells = [c for c in deck if not is_land(c) and c.board != "commander"]
    land_count = sum(c.quantity for c in lands)
    if not land_count or not spells:
        return None

    # Lands against Karsten's formula
    average, _ = average_mana_value(deck)
    cheap = sum(c.quantity for c in spells if cheap_draw(c) or cheap_ramp(c))
    wanted = LAND_INTERCEPT + LAND_PER_MANA_VALUE * (average or 0) - LAND_PER_CHEAP_SPELL * cheap
    have = land_count + MDFC_LAND * sum(c.quantity for c in spells if is_land_back(c))
    short = wanted - have
    land_part = _clamp(1 - (short - LAND_ERROR) / (2 * LAND_ERROR))

    # Untapped
    taplands = sum(tapped(c) * c.quantity for c in lands)
    untapped = 1 - taplands / land_count
    untapped_part = _clamp((untapped - UNTAPPED_NONE) / (UNTAPPED_FULL - UNTAPPED_NONE))

    # Coloured sources by the spell's mana value: 1 (untapped lands), 2 (and dorks), 3+ (and rocks)
    by_cost = {m: dict.fromkeys(COLOURS, 0.0) for m in (1, 2, 3)}

    def add(colours: Iterable[str], amount: float, costs: Iterable[int]) -> None:
        for colour in colours:
            for m in costs:
                by_cost[m][colour] += amount

    for land in lands:
        colours, weight = _land_colours(land, deck_colours)
        add(colours, weight * (1 - tapped(land)) * land.quantity, (1,))
        add(colours, weight * land.quantity, (2, 3))
    for spell in spells:
        if is_land_back(spell):
            add(set(spell.produced_mana) & set(COLOURS), MDFC_SOURCE * spell.quantity, (2, 3))
        elif (spell.mana_value or 0) <= 2:
            if _is_creature(spell):
                add(set(spell.produced_mana) & set(COLOURS), DORK_SOURCE * spell.quantity, (2, 3))
            else:
                add(_ramp_colours(spell, deck_colours), ROCK_SOURCE * spell.quantity, (3,))

    shares: list[tuple[float, int]] = []
    for card in commanders + spells:
        pips, cost = pure_pips(card.mana_cost)
        if not pips:
            continue
        extra = GOLD_EXTRA if len(set(pips) - {"C"}) > 1 else 0
        have_by = by_cost[min(max(cost, 1), 3)]
        share = min(min(have_by[c] / (sources_wanted(n, cost) + extra), 1.0) for c, n in pips.items())
        shares.append((share, card.quantity))
    weight = sum(q for _, q in shares)
    met = sum(s * q for s, q in shares) / weight if weight else 1.0
    sources_part = _clamp((met - SOURCES_NONE) / (1 - SOURCES_NONE))

    score = (WEIGHTS["lands"] * land_part + WEIGHTS["sources"] * sources_part
             + WEIGHTS["untapped"] * untapped_part)
    return {"score": score, "lands": round(have, 1), "recommended_lands": round(wanted, 1),
            "untapped": round(untapped, 3), "sources": round(met, 3),
            "parts": {"lands": land_part, "sources": sources_part, "untapped": untapped_part}}
