import { meAddress } from '../me/addresses';

/** Where a deck is edited: the profile, with the deck sheet open on it (`meAddress` in components/me). */
export function editDeckAddress(deckId: string): string {
  return meAddress({ deck: deckId });
}

