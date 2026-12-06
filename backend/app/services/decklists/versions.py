"""What changed between two decklists."""
from app.models.decklist import CardChange, DeckCard

# The maybeboard is a wish list, not the deck: changes there don't make a new version.
UNVERSIONED_BOARDS = {"maybeboard"}


def _counts(cards: list[DeckCard]) -> dict[tuple[str, str], tuple[int, str]]:
    counts: dict[tuple[str, str], tuple[int, str]] = {}
    for card in cards:
        if card.board in UNVERSIONED_BOARDS:
            continue
        key = (card.board, card.name_key)
        qty, _ = counts.get(key, (0, card.name))
        counts[key] = (qty + card.quantity, card.name)
    return counts


def diff_cards(old: list[DeckCard], new: list[DeckCard]) -> tuple[list[CardChange], list[CardChange]]:
    """(added, removed) between two lists, by board and card name; printings don't count."""
    before, after = _counts(old), _counts(new)
    added, removed = [], []
    for key in sorted(set(before) | set(after)):
        board = key[0]
        old_qty, old_name = before.get(key, (0, None))
        new_qty, new_name = after.get(key, (0, None))
        if new_qty > old_qty:
            added.append(CardChange(name=new_name, board=board, quantity=new_qty - old_qty))
        elif old_qty > new_qty:
            removed.append(CardChange(name=old_name, board=board, quantity=old_qty - new_qty))
    return added, removed
