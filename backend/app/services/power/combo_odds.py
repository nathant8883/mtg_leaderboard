"""Combo odds: the chance a list has one of its combos online by its own turn 6, from a goldfish
Monte Carlo. Natural draws and tutors only, no card draw and no opponents: a floor.

The model (agreed with Nathan):

1. By your turn N you have seen 7 + N cards (multiplayer Commander skips no first draw). Only the
   played cards count; the commander starts in the command zone and is never drawn.
2. One free mulligan (London: draw 7, put 1 on the bottom) only for a seven with 0, 1, 6 or 7
   lands; never to dig for combo pieces. The card put back is a land with four or more lands in
   hand, otherwise the costliest spell.
3. One land drop a turn from the lands in hand. A ramp card (the list score's ramp and fast mana)
   adds 1 mana from the turn after the first turn its mana value fits the mana on hand; casting it
   costs nothing from the combo's budget.
4. A combo (Spellbook's, as the bracket keeps them) is online on turn N when every piece but the
   commander is in hand or was cast, each piece costs no more than the mana on turn N, the mana of
   turns 1 to N together pays for the pieces (the commander's cost too when it is a piece, without
   tax) and `mana_value_needed` on top, and turn N's own mana covers `mana_value_needed`.
5. A tutor (the list score's tutors) seen by turn N whose mana value fits fetches one missing
   piece, any piece, and its mana value comes out of the same budget; the cheapest go first.
6. Card draw is ignored and nobody interacts.

10,000 trials from a fixed seed, so a list always gets the same figure. It is stored on the list
(`DeckList.combo_odds`) under `odds_key`, worked out again when the list's version, the bracket
rules or this model change, off the event loop.
"""
import asyncio
import random
from typing import Any, Optional

from app.models.decklist import DeckCard, DeckList
from app.services.decklists.bracket import RULES_VERSION
from app.services.decklists.bracket import _is_fresh as _bracket_is_fresh
from app.services.decklists.stats import is_land, played
from app.services.power.card_roles import roles_for
from app.services.power.list_score import role_members

COMBO_ODDS_VERSION = 1  # bumped when the model changes, so stored odds are worked out again
TRIALS = 10_000
TURN = 6
SEED = 20261209
MULLIGAN_LANDS = (0, 1, 6, 7)


def odds_key(deck_list: DeckList) -> str:
    """What stored odds were worked out from: the list's version, the bracket rules, this model."""
    return f"{deck_list.version}:{RULES_VERSION}:{COMBO_ODDS_VERSION}"


def _name_keys(name: str) -> set[str]:
    return {name.lower(), name.split(" // ")[0].lower()}


def _prepare(cards: list[DeckCard], bracket: Optional[dict[str, Any]], roles: dict[str, set[str]]):
    """The library as flat per-card arrays and each combo as (pieces to find, mana for pieces, costliest piece, mana to run)."""
    deck = played(cards)
    members = role_members(deck, roles, bracket)
    ramp = {id(c) for c in members["ramp"]}
    tutors = {id(c) for c in members["tutors"]}
    commanders = [c for c in deck if c.board == "commander"]
    library = [c for c in deck if c.board != "commander" for _ in range(max(c.quantity, 0))]

    piece_ids: dict[str, int] = {}  # a card's name → its piece number
    names: dict[str, DeckCard] = {}
    for c in deck:
        for key in _name_keys(c.name):
            names.setdefault(key, c)
    combos = set()
    commander_keys = {k for c in commanders for k in _name_keys(c.name)}
    for combo in (bracket or {}).get("combos") or []:
        pieces, cost, top = [], 0.0, 0.0
        for name in combo.get("cards") or []:
            card = names.get(name.lower()) or names.get(name.split(" // ")[0].lower())
            if card is None:
                break  # a piece the list doesn't play: this combo can't come together
            mv = card.mana_value or 0.0
            cost += mv
            top = max(top, mv)
            if name.lower() not in commander_keys:
                pieces.append(piece_ids.setdefault(card.name, len(piece_ids)))
        else:
            combos.add((frozenset(pieces), cost, top, float(combo.get("mana_value_needed") or 0)))

    land = [is_land(c) for c in library]
    mv = [c.mana_value or 0.0 for c in library]
    kind = [0 if land[i] else 1 if id(c) in ramp else 2 if id(c) in tutors else 3 for i, c in enumerate(library)]
    piece = [piece_ids.get(c.name, -1) for c in library]
    return land, mv, kind, piece, sorted(combos, key=lambda c: (len(c[0]), c[1]))


def simulate(cards: list[DeckCard], bracket: Optional[dict[str, Any]], roles: dict[str, set[str]],
             trials: int = TRIALS, turn: int = TURN, seed: int = SEED) -> float:
    """The share of trials with a combo online by `turn`; 0 with no combo the list can put together."""
    land, mv, kind, piece, combos = _prepare(cards, bracket, roles)
    size = len(land)
    seen_count = 7 + turn
    if not combos or size < seen_count:
        return 0.0
    rng = random.Random(seed)
    sample = rng.sample
    deck_range = range(size)
    online = 0
    for _ in range(trials):
        order = sample(deck_range, seen_count)
        hand = order[:7]
        lands = sum(land[i] for i in hand)
        if lands in MULLIGAN_LANDS:
            order = sample(deck_range, seen_count)
            hand = order[:7]
            lands = sum(land[i] for i in hand)
            if lands > 3:
                hand.remove(next(i for i in hand if land[i]))
                lands -= 1
            else:
                hand.remove(max((i for i in hand if not land[i]), key=lambda i: mv[i]))
        draws = order[7:]

        pending = [mv[i] for i in hand if kind[i] == 1]
        lands_in_hand, played_lands, ramp, total, mana = lands, 0, 0, 0.0, 0.0
        for t in range(turn):
            card = draws[t]
            if land[card]:
                lands_in_hand += 1
            elif kind[card] == 1:
                pending.append(mv[card])
            if lands_in_hand > played_lands:
                played_lands += 1
            mana = played_lands + ramp
            total += mana
            if pending:
                cast = [m for m in pending if m <= mana]
                if cast:
                    ramp += len(cast)
                    pending = [m for m in pending if m > mana]

        seen = hand + draws
        have = {piece[i] for i in seen if piece[i] >= 0}
        tutor_costs = sorted(mv[i] for i in seen if kind[i] == 2 and mv[i] <= mana)
        for pieces, cost, top, needed in combos:
            if top > mana or needed > mana:
                continue
            missing = len(pieces - have)
            if missing > len(tutor_costs):
                continue
            if cost + sum(tutor_costs[:missing]) + needed <= total:
                online += 1
                break
    return online / trials


async def odds_for(deck_list: DeckList, bracket: Optional[dict[str, Any]], roles: dict[str, set[str]]) -> float:
    """The stored odds when they are current; otherwise worked out off the event loop, and stored
    when `bracket` is the list's saved, current one (a bracket made while Spellbook was down isn't)."""
    if is_current(deck_list):
        return deck_list.combo_odds
    odds = await asyncio.to_thread(simulate, deck_list.cards, bracket, roles)
    if _bracket_is_fresh(deck_list) and bracket == deck_list.bracket:
        await deck_list.set({DeckList.combo_odds: odds, DeckList.combo_odds_key: odds_key(deck_list)})
    return odds


def is_current(deck_list: DeckList) -> bool:
    return deck_list.combo_odds is not None and deck_list.combo_odds_key == odds_key(deck_list)


async def refresh_stale_combo_odds() -> int:
    """Work out and store, one list at a time, the odds of every list whose bracket is current and
    whose odds are missing or older than the list, the bracket rules or this model."""
    saved = 0
    async for deck_list in DeckList.find_all():
        if is_current(deck_list) or not _bracket_is_fresh(deck_list):
            continue
        roles = await roles_for(c.oracle_id for c in played(deck_list.cards) if c.oracle_id)
        await odds_for(deck_list, deck_list.bracket, roles)
        saved += 1
    return saved
