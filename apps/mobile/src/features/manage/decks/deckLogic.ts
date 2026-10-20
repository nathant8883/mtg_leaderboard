import type { CreateDeckRequest, DeckResponse } from '@podpal/api-client';

/**
 * When the commander changes the API replaces the art with the new card's
 * default, so a picked printing has to be sent again in a second update.
 */
export function needsArtReapply(
  body: Pick<CreateDeckRequest, 'commander' | 'commander_image_url'>,
  previous: Pick<DeckResponse, 'commander'>,
  saved: Pick<DeckResponse, 'commander_image_url'>,
): boolean {
  const wanted = body.commander_image_url;
  return body.commander !== previous.commander && !!wanted && saved.commander_image_url !== wanted;
}

/** Owned decks minus the quick decks still awaiting review, active first, then by name */
export function sortOwnedDecks<T extends { deck_id: string; deck_name: string; disabled: boolean }>(
  decks: T[],
  pendingIds: ReadonlySet<string>,
): T[] {
  return decks
    .filter((deck) => !pendingIds.has(deck.deck_id))
    .sort((a, b) => Number(a.disabled) - Number(b.disabled) || a.deck_name.localeCompare(b.deck_name));
}
