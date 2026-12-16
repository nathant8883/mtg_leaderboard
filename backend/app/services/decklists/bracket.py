"""Our bracket estimate against the official Commander brackets (beta update of 14 December 2026).

1 Exhibition and 2 Battlecruiser: no Game Changers, two-card combos, chained extra turns or mass land denial.
3 Clash: up to three Game Changers, none of them Permanent Fast Mana; still no two-card combos.
4 High-Power: up to six Game Changers, up to three of them fast mana; combos and extra turns allowed.
5 Unlimited: anything, mass land denial included.
Bracket 1 is a deck's intent, which a list doesn't show, so the floor here is 2.

Game Changers are our own list (game_changers.py). Commander Spellbook's public estimate-bracket call
flags mass land denial and extra turns and finds the deck's combos; tutors are read from oracle text here
(counted, not a bracket rule). Counts only the commander(s) and the main deck.
"""
import logging
import re
from typing import Any, Optional

import httpx

from app.models.decklist import DeckCard, DeckList
from app.models.player import Player
from app.services.decklists.access import can_view
from app.services.decklists.game_changers import is_fast_mana_game_changer, is_game_changer
from app.services.decklists.stats import played

logger = logging.getLogger(__name__)

SPELLBOOK_URL = "https://backend.commanderspellbook.com/estimate-bracket"
HEADERS = {"User-Agent": "PodPal/1.0", "Accept": "application/json"}

# A tutor: searches the library for a non-land card (land searches are ramp).
_TUTOR = re.compile(r"search(?:es)? (?:your|their) library for (?:a|an|up to \w+|any number of|\w+) (?P<what>[^.]*?)card", re.I)
_LAND_SEARCH = re.compile(r"\bland\b|\bForest\b|\bIsland\b|\bSwamp\b|\bMountain\b|\bPlains\b", re.I)
_EXTRA_TURN = re.compile(r"extra turn", re.I)
# "Gift an extra turn (...)": the extra turn goes to an opponent.
_GIFTED_TURN = re.compile(r"gift an extra turn(?: \([^)]*\))?", re.I)

# Bumped when the rules change, so saved estimates are worked out again.
RULES_VERSION = 10
# A combo the brackets count: it wins, makes something infinite or locks the table. "Near-infinite
# lifegain" (Swords to Plowshares on Jumbo Cactuar) is a lot of something, not a combo that ends a game.
_DECISIVE = re.compile(r"^infinite\b|\bwins? the game\b|\bloses? the game\b", re.I)
# The Game Changers each bracket allows, and how many of them may be Permanent Fast Mana
CLASH_GAME_CHANGERS = 3
HIGH_POWER_GAME_CHANGERS = 6
HIGH_POWER_FAST_MANA = 3

# Whether players who can't open a hidden list still see the cards behind its bracket
# (Game Changers, combos, tutors...). Off: they see the counts only.
HIDDEN_LIST_SHOWS_BRACKET_CARDS = False
BRACKET_CARD_KEYS = ("game_changers", "fast_mana_game_changers", "extra_turns", "mass_land_denial", "tutors", "combos")
# Lands in general: a wipe that spares lands ("all nonland permanents", "except for … lands"), a land
# that sacrifices its owner's own lands, or one land kept tapped is not mass land denial.
_MLD = re.compile(
    r"(?:destroy|exile) all (?:nonbasic )?lands"
    r"|(?:destroy|exile) all (?:permanents|artifacts, creatures, and lands)(?![^.]*except[^.]*lands)"
    r"|\beach (?:player|opponent) sacrifices (?:all|half|a third of|\w+) (?:the )?(?:\w+ )?lands"
    r"|\blands don't untap", re.I)


def _is_planeswalker(card: DeckCard) -> bool:
    return "planeswalker" in (card.type_line or "").lower()


def _needed(combo: dict[str, Any]) -> int:
    """The cards a combo needs besides the ones it names (Spellbook's templates)."""
    return sum(max(1, (r or {}).get("quantity") or 1) for r in combo.get("requires") or [])


def is_tutor(card: DeckCard) -> bool:
    for found in _TUTOR.finditer(card.oracle_text or ""):
        if not _LAND_SEARCH.search(found.group("what")):
            return True
    return False


def gives_extra_turn(card: DeckCard, spellbook_says: bool) -> bool:
    """An extra turn for you; one gifted to an opponent doesn't count."""
    if card.oracle_text is None:
        return spellbook_says
    return bool(_EXTRA_TURN.search(_GIFTED_TURN.sub("", card.oracle_text)))


def _names(cards: list[DeckCard]) -> list[str]:
    return sorted({c.name for c in cards})


def estimate(cards: list[DeckCard], spellbook: Optional[dict] = None) -> dict[str, Any]:
    deck = played(cards)
    flags = {}
    combos: list[dict[str, Any]] = []
    if spellbook:
        for entry in spellbook.get("cards") or []:
            name = ((entry or {}).get("card") or {}).get("name")
            if name:
                flags[name.lower()] = entry
        for entry in spellbook.get("combos") or []:
            combo = entry.get("combo") or {}
            names = [((u or {}).get("card") or {}).get("name") for u in combo.get("uses") or []]
            names = [n for n in names if n]
            if not entry.get("relevant", True) or not names:
                continue
            produces = [((p or {}).get("feature") or {}).get("name") or "" for p in (combo.get("produces") or [])]
            combos.append({
                "cards": names,
                # Two cards, the commander counted like any other, and so is a card the combo needs that Spellbook
                # names only by what it does ("Card That Gives Lifelink"). Spellbook's own call leaves both out
                # (Calgar + Altar + Plunderer, Shalai and Hallar + Leonardo + a lifelink card), which no rule says
                "two_card": bool(entry.get("definitelyTwoCard")) and len(set(names)) + _needed(combo) == 2,
                "results": produces[:3],
                # Every result, not just the three kept: a win can come fourth
                "decisive": bool(entry.get("lock")) or any(_DECISIVE.search(r) for r in produces),
                "speed": entry.get("speed"),
                "lock": bool(entry.get("lock")),
                "salt": combo.get("salt"),
                "salt_votes": combo.get("saltVoteCount") or 0,
                "mana_value_needed": combo.get("manaValueNeeded"),
                "bracket_tag": combo.get("bracketTag"),
            })

    def flagged(card: DeckCard, key: str) -> bool:
        entry = flags.get(card.name.lower()) or flags.get(card.name.split(" // ")[0].lower())
        return bool(entry and entry.get(key))

    game_changers = [c for c in deck if is_game_changer(c.name)]
    fast_mana = [c for c in game_changers if is_fast_mana_game_changer(c.name)]
    extra_turns = [c for c in deck if gives_extra_turn(c, flagged(c, "extraTurn"))]
    # A planeswalker's loyalty ability (Liliana, Dreadhorde General's −9) isn't a deck built to deny mana
    mass_land_denial = [c for c in deck if not _is_planeswalker(c)
                        and (flagged(c, "massLandDenial") or _MLD.search(c.oracle_text or ""))]
    tutors = [c for c in deck if is_tutor(c)]
    two_card = [c for c in combos if c["two_card"] and c["decisive"]]

    # Each rule's bracket; the deck's is the highest, and its reasons the rules that reach it
    rules: list[tuple[str, int]] = []
    if game_changers:
        many = len(game_changers)
        rules.append(("game_changers", 3 if many <= CLASH_GAME_CHANGERS else 4 if many <= HIGH_POWER_GAME_CHANGERS else 5))
    if fast_mana:
        rules.append(("fast_mana_game_changers", 4 if len(fast_mana) <= HIGH_POWER_FAST_MANA else 5))
    if two_card:
        rules.append(("two_card_combos", 4))
    if len(extra_turns) > 1:
        rules.append(("extra_turns", 4))
    if mass_land_denial:
        rules.append(("mass_land_denial", 5))
    bracket = max([2, *(level for _, level in rules)])
    reasons = sorted({key for key, level in rules if level == bracket and bracket > 2})
    return {
        "bracket": bracket,
        "reasons": reasons,
        "game_changers": _names(game_changers),
        "fast_mana_game_changers": _names(fast_mana),
        "extra_turns": _names(extra_turns),
        "mass_land_denial": _names(mass_land_denial),
        "tutors": _names(tutors),
        "combos": combos,
        "spellbook": spellbook is not None,
        "rules": RULES_VERSION,
    }



async def fetch_spellbook(cards: list[DeckCard], client: httpx.AsyncClient) -> Optional[dict]:
    deck = played(cards)
    body = {
        "commanders": [{"card": c.name, "quantity": c.quantity} for c in deck if c.board == "commander"],
        "main": [{"card": c.name, "quantity": c.quantity} for c in deck if c.board != "commander"],
    }
    try:
        response = await client.post(SPELLBOOK_URL, json=body, headers=HEADERS, timeout=30.0)
        response.raise_for_status()
        return response.json()
    except (httpx.HTTPError, ValueError) as exc:
        logger.warning("Commander Spellbook bracket call failed: %s", exc)
        return None


def _is_fresh(deck_list: DeckList) -> bool:
    return bool(deck_list.bracket and deck_list.bracket_version == deck_list.version
                and deck_list.bracket.get("rules") == RULES_VERSION)


async def bracket_for(deck_list: DeckList, client: Optional[httpx.AsyncClient] = None) -> dict[str, Any]:
    """The list's bracket, worked out again when its version or our rules have moved on."""
    if _is_fresh(deck_list):
        return deck_list.bracket
    own = client is None
    client = client or httpx.AsyncClient(timeout=30.0)
    try:
        spellbook = await fetch_spellbook(deck_list.cards, client)
    finally:
        if own:
            await client.aclose()
    result = estimate(deck_list.cards, spellbook)
    if spellbook is not None:
        await deck_list.set({DeckList.bracket: result, DeckList.bracket_version: deck_list.version})
    return result


def bracket_view(deck_list: DeckList, bracket: dict[str, Any], viewer: Optional[Player]) -> dict[str, Any]:
    """The bracket as `viewer` may see it: counts only when they can't open the list."""
    result = dict(bracket)
    result["counts"] = {key: len(result.get(key) or []) for key in BRACKET_CARD_KEYS}
    result["cards_hidden"] = False
    if not can_view(deck_list, viewer) and not HIDDEN_LIST_SHOWS_BRACKET_CARDS:
        for key in BRACKET_CARD_KEYS:
            result[key] = []
        result["cards_hidden"] = True
    result["source_bracket"] = deck_list.source_bracket
    result["source_auto_bracket"] = deck_list.source_auto_bracket
    result["source"] = deck_list.source
    return result


async def refresh_stale_brackets(client: Optional[httpx.AsyncClient] = None) -> int:
    """Work out again, one list at a time, every bracket left by older rules or an older list."""
    saved = 0
    own = client is None
    client = client or httpx.AsyncClient(timeout=30.0)
    try:
        async for deck_list in DeckList.find_all():
            if _is_fresh(deck_list):
                continue
            await bracket_for(deck_list, client)
            if _is_fresh(deck_list):
                saved += 1
    finally:
        if own:
            await client.aclose()
    return saved
