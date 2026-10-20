/**
 * Runtime for pending event completions (see pendingCompletion.ts): the
 * stored list, the created-match listener, and retries when the app comes
 * back online or to the foreground.
 *
 * The match itself always goes through the offline queue's normal save path
 * (lib/offlineQueue's saveMatch). Only complete-match is held here. When a
 * completion is waiting on its queued match, the queue is synced through its
 * own single-flight sync on whatever connection is up: an event table's
 * result is time-sensitive, unlike casual games' Wi-Fi-only auto-sync.
 */
import { eventsCompletePodMatch, matchesGetAllMatches } from '@podpal/api-client';
import type { CreateMatchRequest, NamedEntity } from '@podpal/core';
import NetInfo from '@react-native-community/netinfo';
import * as Crypto from 'expo-crypto';
import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import {
  applyCreatedMatch,
  deserializeCompletions,
  isSameMatch,
  matchKey,
  mergeProcessed,
  newPendingCompletion,
  processAll,
  serializeCompletions,
  type CompletionDeps,
  type PendingCompletion,
} from '@/features/events/completion/pendingCompletion';
import { EVENT_ENDPOINTS } from '@/features/events/queries';
import { invalidateEndpoints } from '@/features/manage/queries';
import { onMatchCreated, unwrap } from '@/features/tracker/queue/queueHttp';
import { queryClient } from '@/lib/api';
import { isOnlineNow, offlineQueue, saveMatch, syncQueue } from '@/lib/offlineQueue';

const KEY = 'events.pendingCompletions';

let records: PendingCompletion[] = [];
const listeners = new Set<() => void>();
/** Server ids by match key, as the queue reports creations */
const captured = new Map<string, string>();

function publish(next: PendingCompletion[]) {
  records = next;
  listeners.forEach((listener) => listener());
}

let loaded: Promise<void> | null = null;
function ensureLoaded(): Promise<void> {
  loaded ??= Storage.getItemAsync(KEY)
    .then((raw) => {
      // Anything added before the load finished is kept
      const stored = deserializeCompletions(raw).filter((r) => !records.some((mine) => mine.id === r.id));
      publish([...stored, ...records]);
    })
    .catch(() => {});
  return loaded;
}

let writes: Promise<unknown> = Promise.resolve();
function persist(): Promise<void> {
  const raw = serializeCompletions(records);
  const write = writes.then(() => Storage.setItemAsync(KEY, raw));
  writes = write.catch(() => {});
  return write;
}

async function update(fn: (current: PendingCompletion[]) => PendingCompletion[]): Promise<void> {
  await ensureLoaded();
  publish(fn(records));
  await persist();
}

const deps: CompletionDeps = {
  isOnline: isOnlineNow,
  capturedId: (key) => captured.get(key) ?? null,
  async queuedMatch(key) {
    const match = (await offlineQueue.getAllMatches()).find((m) => matchKey(m.matchData) === key);
    return match ? { error: match.lastError?.message ?? null } : null;
  },
  syncQueue,
  async findServerMatch(record) {
    const matches = await unwrap(matchesGetAllMatches({ query: { limit: 50 } }));
    return matches.find((m) => isSameMatch(m, record.request, record.eventId))?.id ?? null;
  },
  async completeMatch(record, matchId) {
    await unwrap(
      eventsCompletePodMatch({
        path: { event_id: record.eventId, round_num: record.round, pod_index: record.podIndex },
        body: { match_id: matchId, is_alt_win: record.isAltWin },
      }),
    );
  },
};

const refreshEvents = () => invalidateEndpoints(queryClient, EVENT_ENDPOINTS);

let running: Promise<void> | null = null;
let rerun = false;

/** Process every waiting completion; one run at a time, re-running once if asked meanwhile */
export function runPendingCompletions(): Promise<void> {
  if (running) {
    rerun = true;
    return running;
  }
  running = (async () => {
    try {
      do {
        rerun = false;
        await ensureLoaded();
        if (!records.some((r) => r.status === 'waiting')) break;
        const processed = await processAll(records, deps);
        await update((latest) => mergeProcessed(latest, processed));
        if (processed.completed.length > 0) await refreshEvents();
      } while (rerun);
    } finally {
      running = null;
    }
  })();
  return running;
}

// Stamp server ids on records whenever the queue creates a match, wherever it was synced
onMatchCreated((created) => {
  captured.set(matchKey(created.match), created.id);
  void (async () => {
    await ensureLoaded();
    const key = matchKey(created.match);
    if (!records.some((r) => !r.serverMatchId && matchKey(r.request) === key)) return;
    await update((current) => applyCreatedMatch(current, created));
    void runPendingCompletions();
  })();
});

export type FinishResult =
  | { type: 'completed' }
  | { type: 'waiting' }
  | { type: 'failed'; message: string }
  | { type: 'duplicate' };

/**
 * Save a finished event match: record the pending completion first (so a
 * crash can't lose it), queue the match through the normal path, then try
 * complete-match straight away.
 */
export async function finishEventMatch(input: {
  eventId: string;
  eventName: string;
  round: number;
  podIndex: number;
  isAltWin: boolean;
  request: CreateMatchRequest;
  players: NamedEntity[];
  decks: NamedEntity[];
}): Promise<FinishResult> {
  const record = newPendingCompletion({
    id: Crypto.randomUUID(),
    eventId: input.eventId,
    eventName: input.eventName,
    round: input.round,
    podIndex: input.podIndex,
    isAltWin: input.isAltWin,
    request: input.request,
    now: Date.now(),
  });
  await update((current) => [...current, record]);

  let saved: Awaited<ReturnType<typeof saveMatch>>;
  try {
    saved = await saveMatch(input.request, input.players, input.decks);
  } catch (error) {
    await update((current) => current.filter((r) => r.id !== record.id));
    throw error;
  }
  if (saved === 'duplicate') {
    await update((current) => current.filter((r) => r.id !== record.id));
    return { type: 'duplicate' };
  }

  // One processing path for everything: the run (or the one already going) picks this record up
  await runPendingCompletions();
  const after = records.find((r) => r.id === record.id);
  if (!after) return { type: 'completed' };
  if (after.status === 'failed') return { type: 'failed', message: after.lastError ?? 'Failed' };
  return { type: 'waiting' };
}

export async function dismissCompletion(id: string): Promise<void> {
  await update((current) => current.filter((r) => r.id !== id));
}

/** Give a failed completion another go */
export async function retryCompletion(id: string): Promise<void> {
  await update((current) => current.map((r) => (r.id === id ? { ...r, status: 'waiting' as const } : r)));
  await runPendingCompletions();
}

let autoRetryStarted = false;

/**
 * Load stored completions and retry them now, whenever a connection comes
 * up, and whenever the app returns to the foreground. Idempotent.
 */
export function startCompletionAutoRetry(): void {
  if (autoRetryStarted) return;
  autoRetryStarted = true;
  void runPendingCompletions();
  let wasOnline = false;
  NetInfo.addEventListener((state) => {
    const online = state.isConnected === true && state.isInternetReachable !== false;
    if (online && !wasOnline) void runPendingCompletions();
    wasOnline = online;
  });
  AppState.addEventListener('change', (status) => {
    if (status === 'active') void runPendingCompletions();
  });
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  void ensureLoaded();
  return () => listeners.delete(listener);
}

const getSnapshot = () => records;

/** Every pending event completion, live */
export function usePendingCompletions(): PendingCompletion[] {
  return useSyncExternalStore(subscribe, getSnapshot);
}
