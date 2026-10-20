/**
 * Finishing an event match takes two calls: create the match (through the
 * offline queue, like any tracked game) and then complete-match on the event
 * with the new match's id. A "pending completion" is the small record that
 * keeps the second call alive when the first one had to wait for a signal.
 *
 * Lifecycle of a record:
 *   waiting, no serverMatchId
 *     -> the queue syncs the match (here or anywhere else in the app) and the
 *        created-match listener stamps its server id on the record
 *     -> or the match is gone from the queue without us seeing it (app killed
 *        mid-sync): look the match up on the server by its contents
 *   waiting, serverMatchId
 *     -> complete-match succeeds (or the table is already completed): removed
 *     -> network / 5xx / 401: stays waiting, retried later
 *     -> any other 4xx (round moved on, event cancelled or deleted...): failed,
 *        shown to the user to dismiss or retry
 *
 * Everything here is pure; completionStore.ts wires it to storage, the queue
 * and the API.
 */
import { canonicalMatchString, type CreateMatchRequest } from '@podpal/core';
import type { MatchResponse } from '@podpal/api-client';

import { HttpStatusError, NetworkError } from '@/features/tracker/queue/queueHttp';

export type CompletionStatus = 'waiting' | 'failed';

export interface PendingCompletion {
  id: string;
  eventId: string;
  eventName: string;
  round: number;
  podIndex: number;
  isAltWin: boolean;
  /** The match as queued; identifies it in the queue and on the server */
  request: CreateMatchRequest;
  serverMatchId: string | null;
  status: CompletionStatus;
  attempts: number;
  lastError: string | null;
  createdAt: number;
}

/**
 * Identity of a queued match: core's dedupe string (pairs, winner, date) plus
 * the duration, which tells two games between the same table apart.
 */
export function matchKey(request: CreateMatchRequest): string {
  return `${canonicalMatchString(request)}|${request.duration_seconds ?? ''}`;
}

export function newPendingCompletion(input: {
  id: string;
  eventId: string;
  eventName: string;
  round: number;
  podIndex: number;
  isAltWin: boolean;
  request: CreateMatchRequest;
  now: number;
}): PendingCompletion {
  const { now, ...rest } = input;
  return { ...rest, serverMatchId: null, status: 'waiting', attempts: 0, lastError: null, createdAt: now };
}

/** The queue created a match on the server: stamp its id on the matching record */
export function applyCreatedMatch(
  records: readonly PendingCompletion[],
  created: { match: CreateMatchRequest; id: string },
): PendingCompletion[] {
  const key = matchKey(created.match);
  let changed = false;
  const next = records.map((record) => {
    if (record.serverMatchId || matchKey(record.request) !== key) return record;
    changed = true;
    return { ...record, serverMatchId: created.id };
  });
  return changed ? next : [...records];
}

/** True when a server match is the one this record queued (fallback lookup) */
export function isSameMatch(server: MatchResponse, request: CreateMatchRequest, eventId: string): boolean {
  if (server.event_id && server.event_id !== eventId) return false;
  if (server.match_date !== request.match_date) return false;
  if (server.winner_player_id !== request.winner_player_id || server.winner_deck_id !== request.winner_deck_id) {
    return false;
  }
  if ((server.duration_seconds ?? null) !== (request.duration_seconds ?? null)) return false;
  const pairs = (list: { player_id: string; deck_id: string }[]) =>
    list
      .map((p) => `${p.player_id}:${p.deck_id}`)
      .sort()
      .join(',');
  return pairs(server.players) === pairs(request.player_deck_pairs);
}

// ---------------------------------------------------------------------------
// complete-match outcomes

export type CompleteOutcome =
  | { type: 'done' }
  | { type: 'retry'; message: string }
  | { type: 'failed'; message: string };

const ALREADY_COMPLETED = /already completed/i;

/**
 * Sort a complete-match failure (as thrown by queueHttp's unwrap) into
 * retry-later or give-up. "Already completed" counts as done: the table's
 * result is in, nothing is left to do.
 */
export function classifyCompleteError(error: unknown): CompleteOutcome {
  if (error instanceof NetworkError) return { type: 'retry', message: 'Waiting for a connection' };
  if (error instanceof HttpStatusError) {
    const status = error.response.status;
    const detail = error.response.data.detail ?? error.message;
    if (status === 400 && ALREADY_COMPLETED.test(detail)) return { type: 'done' };
    if (status >= 500 || status === 401 || status === 408 || status === 429) return { type: 'retry', message: detail };
    return { type: 'failed', message: detail };
  }
  return { type: 'retry', message: error instanceof Error ? error.message : 'Something went wrong' };
}

// ---------------------------------------------------------------------------
// Processing

export interface CompletionDeps {
  isOnline(): Promise<boolean>;
  /** Server id the queue reported for a match key, if it has synced in this session */
  capturedId(key: string): string | null;
  /** The match still in the offline queue (with its last sync error), or null once it has left */
  queuedMatch(key: string): Promise<{ error: string | null } | null>;
  /** Sync the offline queue (single flight); ids arrive through capturedId */
  syncQueue(): Promise<void>;
  /** Find an already-created match on the server by its contents */
  findServerMatch(record: PendingCompletion): Promise<string | null>;
  /** POST complete-match; throws like queueHttp's unwrap */
  completeMatch(record: PendingCompletion, matchId: string): Promise<void>;
}

export type ProcessResult =
  | { outcome: 'completed' }
  | { outcome: 'waiting' | 'failed' | 'skipped'; record: PendingCompletion };

const waiting = (record: PendingCompletion, lastError: string | null): ProcessResult => ({
  outcome: 'waiting',
  record: { ...record, status: 'waiting', attempts: record.attempts + 1, lastError },
});

const failed = (record: PendingCompletion, lastError: string): ProcessResult => ({
  outcome: 'failed',
  record: { ...record, status: 'failed', attempts: record.attempts + 1, lastError },
});

/** Move one record as far along as it can go right now */
export async function processCompletion(record: PendingCompletion, deps: CompletionDeps): Promise<ProcessResult> {
  if (record.status === 'failed') return { outcome: 'skipped', record };
  if (!(await deps.isOnline())) return { outcome: 'skipped', record };

  const key = matchKey(record.request);
  let matchId = record.serverMatchId ?? deps.capturedId(key);

  if (!matchId) {
    const queued = await deps.queuedMatch(key);
    if (queued) {
      await deps.syncQueue();
      matchId = deps.capturedId(key);
      if (!matchId) {
        const after = await deps.queuedMatch(key);
        return waiting(record, after?.error ?? queued.error ?? 'Waiting to sync');
      }
    } else {
      try {
        matchId = await deps.findServerMatch(record);
      } catch (error) {
        const outcome = classifyCompleteError(error);
        return waiting(record, outcome.type === 'done' ? null : outcome.message);
      }
      if (!matchId) return failed(record, "The match wasn't found on the server");
    }
  }

  const withId: PendingCompletion = { ...record, serverMatchId: matchId };
  try {
    await deps.completeMatch(withId, matchId);
    return { outcome: 'completed' };
  } catch (error) {
    const outcome = classifyCompleteError(error);
    if (outcome.type === 'done') return { outcome: 'completed' };
    if (outcome.type === 'failed') return failed(withId, outcome.message);
    return waiting(withId, outcome.message);
  }
}

/**
 * Process every record in order. Returns the records still pending (finished
 * ones dropped) and how many completed.
 */
export async function processAll(
  records: readonly PendingCompletion[],
  deps: CompletionDeps,
): Promise<{ records: PendingCompletion[]; completed: PendingCompletion[] }> {
  const remaining: PendingCompletion[] = [];
  const completed: PendingCompletion[] = [];
  for (const record of records) {
    const result = await processCompletion(record, deps);
    if (result.outcome === 'completed') completed.push(record);
    else remaining.push(result.record);
  }
  return { records: remaining, completed };
}

/** Merge processing results into the latest stored list (records may have been added or dismissed meanwhile) */
export function mergeProcessed(
  latest: readonly PendingCompletion[],
  processed: { records: readonly PendingCompletion[]; completed: readonly PendingCompletion[] },
): PendingCompletion[] {
  const done = new Set(processed.completed.map((r) => r.id));
  const updated = new Map(processed.records.map((r) => [r.id, r]));
  return latest
    .filter((r) => !done.has(r.id))
    .map((r) => {
      const next = updated.get(r.id);
      if (!next) return r;
      // Keep an id the listener stamped while we were busy
      return { ...next, serverMatchId: next.serverMatchId ?? r.serverMatchId };
    });
}

export function serializeCompletions(records: readonly PendingCompletion[]): string {
  return JSON.stringify(records);
}

export function deserializeCompletions(raw: string | null): PendingCompletion[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (r): r is PendingCompletion =>
        !!r &&
        typeof r === 'object' &&
        typeof (r as PendingCompletion).id === 'string' &&
        typeof (r as PendingCompletion).eventId === 'string' &&
        typeof (r as PendingCompletion).podIndex === 'number' &&
        typeof (r as PendingCompletion).round === 'number' &&
        !!(r as PendingCompletion).request &&
        Array.isArray((r as PendingCompletion).request.player_deck_pairs),
    );
  } catch {
    return [];
  }
}

/** The record for a table, if its result is still on its way */
export function pendingForPod(
  records: readonly PendingCompletion[],
  eventId: string,
  round: number,
  podIndex: number,
): PendingCompletion | undefined {
  return records.find((r) => r.eventId === eventId && r.round === round && r.podIndex === podIndex);
}
