/**
 * The API data the app keeps on the device: a TanStack Query client whose cache is saved to
 * IndexedDB (its own database, apart from the offline match queue), so screens draw what they
 * last showed at once and ask the server again behind it. Same settings as the mobile app.
 *
 * The cache belongs to one player. It is written with that player's id in its buster, so a
 * cache saved for someone else is never read back, and it is emptied whenever the player
 * changes or signs out (`setCacheOwner`).
 */
import { CACHE_QUERY_DEFAULTS, CACHE_SAVE_THROTTLE } from '@podpal/core';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { defaultShouldDehydrateQuery, dehydrate, QueryClient, type Query, type QueryKey } from '@tanstack/react-query';
import type { PersistedClient } from '@tanstack/react-query-persist-client';
import { createStore, del, get, set } from 'idb-keyval';

import { APP_VERSION } from '../version';
import { authService } from './auth';

export { CACHE_MAX_AGE } from '@podpal/core';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      ...CACHE_QUERY_DEFAULTS,
      // Ask even when the browser says it is offline: its guess is often wrong, and an answer
      // the service worker kept still comes back. A failed ask keeps the saved data on screen.
      networkMode: 'always',
    },
  },
});

const store = createStore('podpal-query-cache', 'cache');
const KEY = 'query-cache';

export const queryPersister = createAsyncStoragePersister({
  storage: {
    getItem: (key) => get<string>(key, store).then((value) => value ?? null),
    setItem: (key, value) => set(key, value, store),
    removeItem: (key) => del(key, store),
  },
  key: KEY,
  throttleTime: CACHE_SAVE_THROTTLE,
});

/** A query whose answer stays in memory only: `meta: PRIVATE` (decklists and the like). */
export const PRIVATE = { private: true } as const;

/** What is written to the device: answered queries, never private ones. */
export const shouldSaveQuery = (query: Query): boolean => defaultShouldDehydrateQuery(query) && query.meta?.private !== true;

/** Writes the cache now, as the persister would, without waiting out its throttle (the page is going away). */
export function saveCacheNow(buster: string): void {
  const client: PersistedClient = {
    buster,
    timestamp: Date.now(),
    clientState: dehydrate(queryClient, { shouldDehydrateQuery: shouldSaveQuery }),
  };
  set(KEY, JSON.stringify(client), store).catch((err) => console.warn('Could not save the data:', err));
}

// ─── Owner ──────────────────────────────────────────────────────

let owner: string | null = authService.getStartingPlayer()?.id ?? null;
const ownerWatchers = new Set<() => void>();

/** The player the cache holds data for, null when nobody is signed in. */
export const cacheOwner = (): string | null => owner;

export function watchCacheOwner(watcher: () => void): () => void {
  ownerWatchers.add(watcher);
  return () => {
    ownerWatchers.delete(watcher);
  };
}

/** The buster the cache is saved with: the app version, the build (a new build can change what an answer
 *  holds without a new version, as on staging) and whose data it is. */
export const cacheBuster = (player: string | null = owner): string => `${APP_VERSION}:${__BUILD_ID__}:${player ?? ''}`;

/** The service worker's copies of API answers, which are as much one player's as the cache. */
export const API_RESPONSE_CACHES = ['api-players-cache', 'api-decks-cache'];

async function forgetApiResponses(): Promise<void> {
  if (!('caches' in window)) return;
  try {
    await Promise.all(API_RESPONSE_CACHES.map((name) => caches.delete(name)));
  } catch (err) {
    console.warn('Could not clear API caches:', err);
  }
}

/**
 * Says whose data the cache is for. A different player (or nobody) empties it first, in memory
 * and on the device, along with the service worker's copies of API answers.
 */
export function setCacheOwner(playerId: string | null): void {
  if (playerId === owner) return;
  queryClient.cancelQueries();
  queryClient.clear();
  void queryPersister.removeClient();
  void forgetApiResponses();
  owner = playerId;
  ownerWatchers.forEach((watcher) => watcher());
}

// ─── Keys ───────────────────────────────────────────────────────

/** A key for what the server answers about the player's current pod. */
export const podKey = (podId: string | null | undefined, ...rest: unknown[]): QueryKey => ['pod', podId ?? null, ...rest];

/** A key for what belongs to the player whatever the pod. */
export const meKey = (playerId: string | null | undefined, ...rest: unknown[]): QueryKey => ['me', playerId ?? null, ...rest];

/**
 * Drops what was saved for every pod but this one: the server answers for the player's current
 * pod, so what was asked for under another pod's key around a switch may be this pod's.
 */
export function forgetOtherPods(podId: string | null): void {
  queryClient.removeQueries({ predicate: (query) => query.queryKey[0] === 'pod' && query.queryKey[1] !== podId });
}

// ─── Freshness ──────────────────────────────────────────────────

/** Something changed on the server: every saved answer is stale, and screens on view ask again. */
export function dataChanged(): void {
  void queryClient.invalidateQueries();
}

// A saved or synced game, from wherever it was recorded
window.addEventListener('refreshMatches', dataChanged);
