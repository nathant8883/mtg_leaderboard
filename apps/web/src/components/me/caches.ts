/** Requests the me screens make once and share: a deck's bracket, a player's Elo history. */
import { createRequestCache, eloSeries, type RequestCache } from '@podpal/core';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';

import { DECKLIST_CHANGED } from '../deck/addresses';
import { decklistApi, eventApi, podDynamicsApi, type SeasonParam, type StandingsEntry } from '../../services/api';

/** A deck's bracket, 1 to 5. Null when its list gives none. */
const brackets = createRequestCache<number | null>(async (deckId) => {
  const data = await decklistApi.bracket(deckId);
  return typeof data.bracket === 'number' ? data.bracket : null;
});

/** A deck's list changed: its bracket is asked for again. */
export function forgetBracket(deckId: string) {
  brackets.delete(deckId);
}

// A list linked, refreshed, hidden or unlinked on the deck's page: the tile's chip is read again
// the next time the profile draws it
window.addEventListener(DECKLIST_CHANGED, (event) => {
  const deckId = (event as CustomEvent<{ deckId?: string }>).detail?.deckId;
  if (deckId) forgetBracket(deckId);
  else brackets.clear();
});

const SEPARATOR = '|';

/** A player's Elo after each game of a season, oldest first. Keyed by pod, season and player. */
const histories = createRequestCache<number[]>(async (key) => {
  const [, season, playerId] = key.split(SEPARATOR);
  const scope: SeasonParam = season === 'all' || season === 'current' ? season : Number(season);
  const data = await podDynamicsApi.getEloHistory(playerId, scope);
  return eloSeries(data.history);
});

// A saved game moves everyone's Elo, and another pod has its own: the lines are asked for again,
// and the screens drawing them are told
let historyEpoch = 0;
const historyWatchers = new Set<() => void>();
function forgetHistories() {
  histories.clear();
  historyEpoch += 1;
  historyWatchers.forEach((watcher) => watcher());
}
function watchHistories(watcher: () => void) {
  historyWatchers.add(watcher);
  return () => {
    historyWatchers.delete(watcher);
  };
}
window.addEventListener('refreshMatches', forgetHistories);
window.addEventListener('podSwitched', forgetHistories);

/** What a cache holds for these keys, filled in as each arrives. A key that fails stays out. */
function useCached<V>(cache: RequestCache<V>, keys: readonly string[], stamp: number = 0): Record<string, V> {
  const [values, setValues] = useState<Record<string, V>>({});
  const signature = keys.join('\n');

  useEffect(() => {
    let stale = false;
    const wanted = signature ? signature.split('\n') : [];
    const known: Record<string, V> = {};
    for (const key of wanted) {
      const value = cache.peek(key);
      if (value !== undefined) known[key] = value;
    }
    // What was drawn for a key stays until its new value lands
    setValues((before) => {
      const kept: Record<string, V> = {};
      for (const key of wanted) {
        if (key in known) kept[key] = known[key];
        else if (key in before) kept[key] = before[key];
      }
      return kept;
    });
    for (const key of wanted) {
      if (key in known) continue;
      cache
        .get(key)
        .then((value) => {
          if (!stale) setValues((before) => ({ ...before, [key]: value }));
        })
        .catch(() => {
          // Offline, or no list any more: nothing is drawn for it
        });
    }
    return () => {
      stale = true;
    };
  }, [cache, signature, stamp]);

  return values;
}

/**
 * The bracket of each deck that has a list, by deck id. A deck is missing until its bracket is
 * known. Change `stamp` after a list changes to read them again.
 */
export function useBrackets(deckIds: readonly string[], stamp: number = 0): Record<string, number> {
  const found = useCached(brackets, deckIds, stamp);
  return useMemo(() => {
    const known: Record<string, number> = {};
    for (const [id, bracket] of Object.entries(found)) {
      if (bracket != null) known[id] = bracket;
    }
    return known;
  }, [found]);
}

/** The Elo line of each listed player for a season, by player id. */
export function useEloSeries(playerIds: readonly string[], season: SeasonParam, podId: string | undefined): Record<string, number[]> {
  const prefix = `${podId ?? ''}${SEPARATOR}${season}${SEPARATOR}`;
  const epoch = useSyncExternalStore(watchHistories, () => historyEpoch);
  const found = useCached(
    histories,
    playerIds.map((id) => `${prefix}${id}`),
    epoch,
  );
  const result: Record<string, number[]> = {};
  for (const [key, series] of Object.entries(found)) {
    if (key.startsWith(prefix)) result[key.slice(prefix.length)] = series;
  }
  return result;
}

/** An event's final standings, for the badge of a placing in it. */
const standings = createRequestCache<StandingsEntry[]>(async (eventId) => (await eventApi.getById(eventId)).standings ?? []);

/** The standings of an event, once they have arrived. Nothing is asked for without an id. */
export function useEventStandings(eventId: string | null | undefined): StandingsEntry[] | null {
  const found = useCached(standings, eventId ? [eventId] : []);
  return eventId ? (found[eventId] ?? null) : null;
}
