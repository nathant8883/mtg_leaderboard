import { routes } from '../../routes';

/**
 * Where a deck is edited: the profile, with the deck sheet open on it. The sheet is the Me
 * area's; the two areas meet at this address (`?deck=<id>`, `DECK_PARAM` in components/me).
 */
export function editDeckAddress(deckId: string): string {
  return `${routes.me()}?deck=${encodeURIComponent(deckId)}`;
}

/** Tells the rest of the app a deck's list was linked, refreshed, hidden, shown or unlinked. */
export const DECKLIST_CHANGED = 'decklistChanged';

export function announceDecklistChange(deckId: string) {
  window.dispatchEvent(new CustomEvent(DECKLIST_CHANGED, { detail: { deckId } }));
}
