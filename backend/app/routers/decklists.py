"""Decklists linked from Moxfield / ManaBox / Archidekt: link, refresh, show or hide, history."""
from typing import Any, Literal, Optional

import httpx
from beanie import PydanticObjectId
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel

from app.middleware.auth import get_current_player, get_optional_player
from app.models.decklist import DeckList, DeckListVersion
from app.models.player import Deck, Player
from app.services.decklists.access import can_view, is_owner
from app.services.decklists.bracket import RULES_VERSION, estimate, fetch_spellbook
from app.services.decklists.common import DecklistError
from app.services.decklists.stats import deck_stats
from app.services.decklists.sync import delete_for_deck, link_deck, refresh_list

router = APIRouter()

NO_DECKLIST = "No decklist"

# Whether players who can't open a hidden list still see the cards behind its bracket
# (Game Changers, combos, tutors...). Off: they see the counts only.
HIDDEN_LIST_SHOWS_BRACKET_CARDS = False
BRACKET_CARD_KEYS = ("game_changers", "extra_turns", "mass_land_denial", "tutors", "combos")


class LinkRequest(BaseModel):
    url: str


class VisibilityRequest(BaseModel):
    visibility: Literal["shown", "hidden"]


def _out(deck_list: DeckList, owner: bool) -> dict[str, Any]:
    data = {
        "deck_id": deck_list.deck_id,
        "source": deck_list.source,
        "url": deck_list.url,
        "source_name": deck_list.source_name,
        "visibility": deck_list.visibility,
        "version": deck_list.version,
        "card_count": sum(c.quantity for c in deck_list.cards if c.board not in ("maybeboard", "sideboard")),
        "cards": [c.model_dump() for c in deck_list.cards],
        "linked_at": deck_list.linked_at,
        "last_checked_at": deck_list.last_checked_at,
        "last_changed_at": deck_list.last_changed_at,
        "is_owner": owner,
    }
    if owner:
        data["next_check_at"] = deck_list.next_check_at
        data["last_error"] = deck_list.last_error
        data["last_error_at"] = deck_list.last_error_at
    return data


async def _visible_list(deck_id: PydanticObjectId, viewer: Optional[Player]) -> DeckList:
    deck_list = await DeckList.find_one(DeckList.deck_id == str(deck_id))
    if not deck_list or not can_view(deck_list, viewer):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=NO_DECKLIST)
    return deck_list


async def _owned_deck(deck_id: PydanticObjectId, player: Player) -> Deck:
    deck = await Deck.get(deck_id)
    if not deck:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Deck not found")
    if deck.player_id != str(player.id):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only the deck's owner can do that")
    return deck


async def _owned_list(deck_id: PydanticObjectId, player: Player) -> DeckList:
    await _owned_deck(deck_id, player)
    deck_list = await DeckList.find_one(DeckList.deck_id == str(deck_id))
    if not deck_list:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=NO_DECKLIST)
    return deck_list


def _error(exc: DecklistError) -> HTTPException:
    return HTTPException(status_code=exc.status_code, detail=exc.message)


@router.get("/{deck_id}/decklist")
async def get_decklist(deck_id: PydanticObjectId, viewer: Optional[Player] = Depends(get_optional_player)):
    deck_list = await _visible_list(deck_id, viewer)
    return _out(deck_list, is_owner(deck_list, viewer))


@router.put("/{deck_id}/decklist")
async def put_decklist(deck_id: PydanticObjectId, body: LinkRequest,
                       player: Player = Depends(get_current_player)):
    deck = await _owned_deck(deck_id, player)
    try:
        deck_list = await link_deck(deck, body.url)
    except DecklistError as exc:
        raise _error(exc)
    return _out(deck_list, True)


@router.patch("/{deck_id}/decklist")
async def patch_decklist(deck_id: PydanticObjectId, body: VisibilityRequest,
                         player: Player = Depends(get_current_player)):
    deck_list = await _owned_list(deck_id, player)
    await deck_list.set({DeckList.visibility: body.visibility})
    return _out(deck_list, True)


@router.post("/{deck_id}/decklist/refresh")
async def refresh_decklist(deck_id: PydanticObjectId, player: Player = Depends(get_current_player)):
    deck_list = await _owned_list(deck_id, player)
    try:
        deck_list = await refresh_list(deck_list)
    except DecklistError as exc:
        raise _error(exc)
    return _out(deck_list, True)


@router.delete("/{deck_id}/decklist", status_code=status.HTTP_204_NO_CONTENT)
async def delete_decklist(deck_id: PydanticObjectId, player: Player = Depends(get_current_player)):
    await _owned_list(deck_id, player)
    await delete_for_deck(str(deck_id))


@router.get("/{deck_id}/decklist/versions")
async def list_versions(deck_id: PydanticObjectId, viewer: Optional[Player] = Depends(get_optional_player)):
    await _visible_list(deck_id, viewer)
    versions = await DeckListVersion.find(
        DeckListVersion.deck_id == str(deck_id)
    ).sort(-DeckListVersion.number).to_list()
    return [v.summary() for v in versions]


@router.get("/{deck_id}/decklist/versions/{number}")
async def get_version(deck_id: PydanticObjectId, number: int,
                      viewer: Optional[Player] = Depends(get_optional_player)):
    await _visible_list(deck_id, viewer)
    version = await DeckListVersion.find_one(
        DeckListVersion.deck_id == str(deck_id), DeckListVersion.number == number
    )
    if not version:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No such version")
    return {**version.summary(), "cards": [c.model_dump() for c in version.cards]}


async def _any_list(deck_id: PydanticObjectId) -> DeckList:
    """Stats and bracket show even when the list itself is hidden."""
    deck_list = await DeckList.find_one(DeckList.deck_id == str(deck_id))
    if not deck_list:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=NO_DECKLIST)
    return deck_list


@router.get("/{deck_id}/decklist/stats")
async def get_stats(deck_id: PydanticObjectId):
    deck_list = await _any_list(deck_id)
    return deck_stats(deck_list.cards)


async def bracket_for(deck_list: DeckList, client: Optional[httpx.AsyncClient] = None) -> dict[str, Any]:
    if (deck_list.bracket and deck_list.bracket_version == deck_list.version
            and deck_list.bracket.get("rules") == RULES_VERSION):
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


@router.get("/{deck_id}/decklist/bracket")
async def get_bracket(deck_id: PydanticObjectId, viewer: Optional[Player] = Depends(get_optional_player)):
    deck_list = await _any_list(deck_id)
    result = dict(await bracket_for(deck_list))
    result["cards_hidden"] = False
    if not can_view(deck_list, viewer) and not HIDDEN_LIST_SHOWS_BRACKET_CARDS:
        result["counts"] = {key: len(result[key]) for key in BRACKET_CARD_KEYS}
        for key in BRACKET_CARD_KEYS:
            result[key] = []
        result["cards_hidden"] = True
    else:
        result["counts"] = {key: len(result[key]) for key in BRACKET_CARD_KEYS}
    result["source_bracket"] = deck_list.source_bracket
    result["source_auto_bracket"] = deck_list.source_auto_bracket
    result["source"] = deck_list.source
    return result
