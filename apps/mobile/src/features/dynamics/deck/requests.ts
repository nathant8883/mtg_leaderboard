/**
 * The deck page's requests. They are asked for by hand, not through the generated query
 * options, because the page has to tell "no such thing" (a deck with no list, a list hidden
 * from this player) from a request that did not get through, and the decklist routes declare
 * no answer types.
 */
import {
  decklistsDeleteDecklist,
  decklistsGetBracket,
  decklistsGetDecklist,
  decklistsGetStats,
  decklistsListVersions,
  decklistsPatchDecklist,
  decklistsPutDecklist,
  decklistsRefreshDecklist,
  decksGetDeck,
  powerGetDeckPower,
  type DeckResponse,
} from '@podpal/api-client';
import type { DeckBracket, DeckPower, DeckStats, Decklist, DecklistVersion, DecklistVisibility } from '@podpal/core';

interface Answer {
  data?: unknown;
  error?: unknown;
  response?: Response;
}

/**
 * The answer's data. Null for a status listed in `missing`; anything else that is not a success
 * is thrown as the server's own words (`{ detail }`), or the TypeError of a request that never arrived.
 */
async function settle<T>(call: Promise<Answer>, missing: readonly number[] = []): Promise<T | null> {
  const { data, error, response } = await call;
  if (response?.ok) return (data ?? null) as T | null;
  if (response && missing.includes(response.status)) return null;
  throw error ?? new TypeError('Network request failed');
}

/** "No such thing": the id matches nothing, or is not an id at all. */
const MISSING = [404, 422];

/** First key of every deck page query. */
export const DECK_PAGE_KEY = 'deckPage';

export const deckPageKeys = {
  deck: (deckId: string) => [DECK_PAGE_KEY, deckId, 'deck'] as const,
  list: (deckId: string) => [DECK_PAGE_KEY, deckId, 'list'] as const,
  bracket: (deckId: string) => [DECK_PAGE_KEY, deckId, 'bracket'] as const,
  stats: (deckId: string) => [DECK_PAGE_KEY, deckId, 'stats'] as const,
  versions: (deckId: string) => [DECK_PAGE_KEY, deckId, 'versions'] as const,
  power: (deckId: string) => [DECK_PAGE_KEY, deckId, 'power'] as const,
};

const path = (deckId: string) => ({ path: { deck_id: deckId } });

/** The deck; null when there is none with this id. */
export const fetchDeck = (deckId: string) => settle<DeckResponse>(decksGetDeck(path(deckId)), MISSING);

/** The list; null when the deck has none, or it is hidden from this player. */
export const fetchList = (deckId: string) => settle<Decklist>(decklistsGetDecklist(path(deckId)), [404]);

/** The bracket estimate, which answers for a hidden list too; null when the deck has no list at all. */
export const fetchBracket = (deckId: string) => settle<DeckBracket>(decklistsGetBracket(path(deckId)), MISSING);

/** Power, rank and record against the pod's decks; null when there is no deck with this id. */
export const fetchPower = (deckId: string) => settle<DeckPower>(powerGetDeckPower(path(deckId)), MISSING);

export const fetchStats = (deckId: string) => settle<DeckStats>(decklistsGetStats(path(deckId)), [404]);

export const fetchVersions = async (deckId: string) => (await settle<DecklistVersion[]>(decklistsListVersions(path(deckId)))) ?? [];

export const linkList = (deckId: string, url: string) => settle<Decklist>(decklistsPutDecklist({ ...path(deckId), body: { url } }));

export const refreshList = (deckId: string) => settle<Decklist>(decklistsRefreshDecklist(path(deckId)));

export const setListVisibility = (deckId: string, visibility: DecklistVisibility) =>
  settle<Decklist>(decklistsPatchDecklist({ ...path(deckId), body: { visibility } }));

export const unlinkList = async (deckId: string): Promise<null> => {
  await settle<unknown>(decklistsDeleteDecklist(path(deckId)));
  return null;
};
