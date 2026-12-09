"""Our bracket estimate against the official Commander brackets (Oct 2025 rules).

Commander Spellbook's public estimate-bracket call flags game changers, mass land
denial, extra turns and the deck's combos, and gives its own bracket tag; tutors are
read from oracle text here (counted, no longer a bracket rule).
Counts only the commander(s) and the main deck.
"""
import logging
import re
from typing import Any, Optional

import httpx

from app.models.decklist import DeckCard, DeckList
from app.models.player import Player
from app.services.decklists.access import can_view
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
RULES_VERSION = 5
# WotC's Bracket 3 allows no "early-game" two-card infinite combo and doesn't say what early is.
# Ours: the pieces you have to draw (the commander is free) plus the mana to run it, by turn 4.
# Spellbook's own grade counts only the mana to run it, which calls a combo early however much
# its pieces cost; we keep its combo list and leave its grade out.
EARLY_COMBO_MANA = 4

# Whether players who can't open a hidden list still see the cards behind its bracket
# (Game Changers, combos, tutors...). Off: they see the counts only.
HIDDEN_LIST_SHOWS_BRACKET_CARDS = False
BRACKET_CARD_KEYS = ("game_changers", "extra_turns", "mass_land_denial", "tutors", "combos")
# Lands in general: a wipe that spares lands ("all nonland permanents", "except for … lands"), a land
# that sacrifices its owner's own lands, or one land kept tapped is not mass land denial.
_MLD = re.compile(
    r"(?:destroy|exile) all (?:nonbasic )?lands"
    r"|(?:destroy|exile) all (?:permanents|artifacts, creatures, and lands)(?![^.]*except[^.]*lands)"
    r"|\beach (?:player|opponent) sacrifices (?:all|half|a third of|\w+) (?:the )?(?:\w+ )?lands"
    r"|\blands don't untap", re.I)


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
            combos.append({
                "cards": names,
                "two_card": bool(entry.get("definitelyTwoCard")),
                "results": [((p or {}).get("feature") or {}).get("name") for p in (combo.get("produces") or [])][:3],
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

    game_changers = [c for c in deck if c.game_changer or flagged(c, "gameChanger")]
    extra_turns = [c for c in deck if gives_extra_turn(c, flagged(c, "extraTurn"))]
    mass_land_denial = [c for c in deck if flagged(c, "massLandDenial") or _MLD.search(c.oracle_text or "")]
    tutors = [c for c in deck if is_tutor(c)]
    commanders = {c.name.lower() for c in deck if c.board == "commander"}
    costs = {c.name.lower(): c.mana_value for c in deck}
    costs.update({c.name.split(" // ")[0].lower(): c.mana_value for c in deck})
    for combo in combos:
        combo["early"] = combo["two_card"] and _assembly(combo, commanders, costs) <= EARLY_COMBO_MANA
    two_card = [c for c in combos if c["two_card"]]

    bracket = 2
    reasons: list[str] = []
    if len(game_changers) > 3:
        bracket = 4
        reasons.append("game_changers")
    if mass_land_denial:
        bracket = 4
        reasons.append("mass_land_denial")
    if two_card:
        bracket = max(bracket, 4 if any(c["early"] for c in two_card) else 3)
        reasons.append("two_card_combos")
    if 1 <= len(game_changers) <= 3:
        bracket = max(bracket, 3)
        reasons.append("game_changers")
    if len(extra_turns) > 1:
        bracket = max(bracket, 3)
        reasons.append("extra_turns")
    return {
        "bracket": bracket,
        "reasons": sorted(set(reasons)),
        "game_changers": _names(game_changers),
        "extra_turns": _names(extra_turns),
        "mass_land_denial": _names(mass_land_denial),
        "tutors": _names(tutors),
        "combos": combos,
        "spellbook": spellbook is not None,
        "rules": RULES_VERSION,
    }


def _assembly(combo: dict[str, Any], commanders: set[str], costs: dict[str, Optional[float]]) -> float:
    """Mana to put the combo's drawn pieces out and run it once. Unknown costs read as never early."""
    total = combo.get("mana_value_needed") or 0
    for name in combo["cards"]:
        if name.lower() in commanders:
            continue
        cost = costs.get(name.lower())
        if cost is None:
            return float("inf")
        total += cost
    return total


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
