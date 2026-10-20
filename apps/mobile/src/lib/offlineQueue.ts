/**
 * Mobile wiring of @podpal/core's offline match queue: SQLite storage,
 * expo-crypto hashing and ids, and the generated API client.
 *
 * Finished matches are queued first and synced after, so a game recorded with
 * no signal is never lost. Auto-sync on reconnect only runs on Wi-Fi/ethernet,
 * like web; saving a match syncs it right away on any connection.
 */
import { createOfflineQueue, type CreateMatchRequest, type NamedEntity, type QueuedMatch } from '@podpal/core';
import { decksGetDeck, matchesCreateMatch, playersGetPlayer } from '@podpal/api-client';
import NetInfo, { NetInfoStateType, type NetInfoState } from '@react-native-community/netinfo';
import * as Crypto from 'expo-crypto';
import { openDatabaseSync } from 'expo-sqlite';

import { createDigestHasher } from '@/features/tracker/queue/digestHasher';
import { createQueueHttp } from '@/features/tracker/queue/queueHttp';
import { createSqliteQueueStorage } from '@/features/tracker/queue/sqliteQueueStorage';
// Configures the API client before any queued request goes out
import '@/lib/api';

const db = openDatabaseSync('offline-queue.db');

/**
 * Core's request types are interfaces, which TS won't match against the
 * generated client's index-signature types; copying the nested records into
 * plain objects satisfies it without a cast.
 */
function toApiRequest(match: CreateMatchRequest) {
  const { elimination_details, player_deck_pairs, ...rest } = match;
  return {
    ...rest,
    player_deck_pairs: player_deck_pairs.map((pair) => ({ ...pair })),
    elimination_details: elimination_details
      ? Object.fromEntries(Object.entries(elimination_details).map(([id, detail]) => [id, { ...detail }]))
      : undefined,
  };
}

export const offlineQueue = createOfflineQueue({
  storage: createSqliteQueueStorage({
    execAsync: (source) => db.execAsync(source),
    runAsync: (source, params) => db.runAsync(source, params),
    getFirstAsync: (source, params) => db.getFirstAsync(source, params),
    getAllAsync: (source, params) => db.getAllAsync(source, params),
  }),
  http: createQueueHttp({
    createMatch: (match) => matchesCreateMatch({ body: toApiRequest(match) }),
    getPlayer: (id) => playersGetPlayer({ path: { player_id: id } }),
    getDeck: (id) => decksGetDeck({ path: { deck_id: id } }),
  }),
  hasher: createDigestHasher(Crypto.digestStringAsync, Crypto.CryptoDigestAlgorithm.SHA256, Crypto.CryptoEncoding.HEX),
  generateId: () => Crypto.randomUUID(),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  logger: __DEV__ ? console : undefined,
});

// ---------------------------------------------------------------------------
// Observable status for the Track tab's pending-sync indicator

export interface QueueStatusSnapshot {
  pending: QueuedMatch[];
  syncing: boolean;
}

let snapshot: QueueStatusSnapshot = { pending: [], syncing: false };
const listeners = new Set<() => void>();

function publish(next: Partial<QueueStatusSnapshot>) {
  snapshot = { ...snapshot, ...next };
  listeners.forEach((listener) => listener());
}

export function subscribeQueueStatus(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getQueueStatus(): QueueStatusSnapshot {
  return snapshot;
}

export async function refreshQueueStatus(): Promise<void> {
  publish({ pending: await offlineQueue.getPendingMatches() });
}

let syncInFlight: Promise<void> | null = null;
let syncLock: Promise<unknown> = Promise.resolve();

/**
 * Run uploads one at a time. A full sync and a single-match sync running
 * together could both POST the same queued match and create a duplicate.
 */
function exclusive<T>(fn: () => Promise<T>): Promise<T> {
  const run = syncLock.then(fn, fn);
  syncLock = run.catch(() => undefined);
  return run;
}

/** Sync every queued match, one run at a time */
export function syncQueue(): Promise<void> {
  syncInFlight ??= (async () => {
    publish({ syncing: true });
    try {
      await exclusive(() => offlineQueue.syncAll());
    } finally {
      syncInFlight = null;
      publish({ syncing: false });
      await refreshQueueStatus();
    }
  })();
  return syncInFlight;
}

function isOnline(state: NetInfoState): boolean {
  return state.isConnected === true && state.isInternetReachable !== false;
}

/** Unmetered connection: Wi-Fi or ethernet, the only kind auto-sync uses */
function isUnmetered(state: NetInfoState): boolean {
  return state.type === NetInfoStateType.wifi || state.type === NetInfoStateType.ethernet;
}

export async function isOnlineNow(): Promise<boolean> {
  return isOnline(await NetInfo.fetch());
}

export type SaveResult = 'synced' | 'queued' | 'duplicate';

/**
 * Queue a finished match, then try to sync it right away if online.
 * Resolves 'queued' when it is waiting for a connection (or the sync failed
 * and it stays in the queue for a retry).
 */
export async function saveMatch(
  match: CreateMatchRequest,
  players: NamedEntity[],
  decks: NamedEntity[],
): Promise<SaveResult> {
  const queued = await offlineQueue.addMatch(match, players, decks);
  if (!queued) return 'duplicate';
  await refreshQueueStatus();
  if (!(await isOnlineNow())) return 'queued';
  const synced = await exclusive(async () => {
    // A sync that held the lock may already have uploaded it
    const stillQueued = (await offlineQueue.getAllMatches()).some((m) => m.id === queued.id);
    return stillQueued ? offlineQueue.syncMatch(queued.id) : true;
  });
  await refreshQueueStatus();
  return synced ? 'synced' : 'queued';
}

let autoSyncStarted = false;

/**
 * Watch connectivity for the life of the app and sync the queue whenever an
 * unmetered connection comes up. NetInfo reports the current state on
 * subscribe, so this also syncs once at start when on Wi-Fi. Idempotent.
 */
export function startQueueAutoSync(): void {
  if (autoSyncStarted) return;
  autoSyncStarted = true;
  let wasOnWifi = false;
  void refreshQueueStatus();
  NetInfo.addEventListener((state) => {
    // Fires on reconnecting, and on moving from cellular to Wi-Fi
    const onWifi = isOnline(state) && isUnmetered(state);
    const cameOnline = onWifi && !wasOnWifi;
    wasOnWifi = onWifi;
    if (!cameOnline) return;
    void (async () => {
      if ((await offlineQueue.getPendingCount()) > 0) await syncQueue();
    })();
  });
}
