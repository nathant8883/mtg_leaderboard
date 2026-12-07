import { meAddress } from '../me/addresses';

/** Where a deck is edited: the profile, with the deck sheet open on it (`meAddress` in components/me). */
export function editDeckAddress(deckId: string): string {
  return meAddress({ deck: deckId });
}

/** Tells the rest of the app a deck's list was linked, refreshed, hidden, shown or unlinked. */
export const DECKLIST_CHANGED = 'decklistChanged';

export function announceDecklistChange(deckId: string) {
  window.dispatchEvent(new CustomEvent(DECKLIST_CHANGED, { detail: { deckId } }));
}
