"""Who may see a decklist: anyone when it's shown, only the deck's owner when hidden."""
from typing import Optional

from app.models.decklist import DeckList
from app.models.player import Player


def is_owner(deck_list: DeckList, viewer: Optional[Player]) -> bool:
    return viewer is not None and str(viewer.id) == deck_list.player_id


def can_view(deck_list: DeckList, viewer: Optional[Player]) -> bool:
    return deck_list.visibility == "shown" or is_owner(deck_list, viewer)


async def viewable_deck_ids(deck_ids: list[str], viewer: Optional[Player]) -> set[str]:
    """Of these decks, the ones with a list this viewer may open."""
    if not deck_ids:
        return set()
    lists = await DeckList.find({"deck_id": {"$in": deck_ids}}).to_list()
    return {dl.deck_id for dl in lists if can_view(dl, viewer)}


async def linked_deck_ids(deck_ids: list[str]) -> set[str]:
    """Of these decks, the ones with a linked list (its stats and bracket show to everyone)."""
    if not deck_ids:
        return set()
    lists = await DeckList.find({"deck_id": {"$in": deck_ids}}).to_list()
    return {dl.deck_id for dl in lists}
