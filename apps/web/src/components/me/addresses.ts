/**
 * Addresses inside the profile. The page itself is `routes.me()`; what is open on it rides in
 * the query, so another screen (a deck's page) can land on the add or edit sheet with a link.
 */
import { TAB_PARAM, routes } from '../../routes';

export const ME_TABS = ['decks', 'games', 'rivals', 'style'] as const;
export type MeTab = (typeof ME_TABS)[number];

/** The query parameter that opens the deck sheet: a deck's id to edit it, `new` to add one. */
export const DECK_PARAM = 'deck';
export const NEW_DECK = 'new';

/** Your profile, on a tab, with the deck sheet open on a deck (or on `NEW_DECK`). */
export function meAddress({ tab, deck }: { tab?: MeTab; deck?: string } = {}): string {
  const query = new URLSearchParams();
  if (tab && tab !== ME_TABS[0]) query.set(TAB_PARAM, tab);
  if (deck) query.set(DECK_PARAM, deck);
  const search = query.toString();
  return search ? `${routes.me()}?${search}` : routes.me();
}
