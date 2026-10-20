import type { MatchResponse } from '@podpal/api-client';
import type { CreateMatchRequest } from '@podpal/core';
import { describe, expect, it } from 'vitest';

import {
  applyCreatedMatch,
  classifyCompleteError,
  deserializeCompletions,
  isSameMatch,
  matchKey,
  mergeProcessed,
  newPendingCompletion,
  pendingForPod,
  processAll,
  processCompletion,
  serializeCompletions,
  type CompletionDeps,
  type PendingCompletion,
} from '@/features/events/completion/pendingCompletion';
import { HttpStatusError, NetworkError } from '@/features/tracker/queue/queueHttp';

const REQUEST: CreateMatchRequest = {
  player_deck_pairs: [
    { player_id: 'p1', deck_id: 'd1' },
    { player_id: 'p2', deck_id: 'd2' },
    { player_id: 'p3', deck_id: 'd3' },
    { player_id: 'p4', deck_id: 'd4' },
  ],
  winner_player_id: 'p2',
  winner_deck_id: 'd2',
  match_date: '2026-10-20',
  duration_seconds: 3600,
};

function record(overrides: Partial<PendingCompletion> = {}): PendingCompletion {
  return {
    ...newPendingCompletion({
      id: 'c1',
      eventId: 'e1',
      eventName: 'Friday Night',
      round: 2,
      podIndex: 1,
      isAltWin: false,
      request: REQUEST,
      now: 1000,
    }),
    ...overrides,
  };
}

/** Scriptable deps: an in-memory queue, a capture map and a recorded complete-match log */
function fakeDeps(options: {
  online?: boolean;
  queued?: { key: string; error: string | null; syncsTo?: string }[];
  captured?: Record<string, string>;
  serverMatch?: string | null;
  findThrows?: unknown;
  completeThrows?: unknown;
} = {}) {
  const captured = new Map(Object.entries(options.captured ?? {}));
  let queued = [...(options.queued ?? [])];
  const calls = { syncQueue: 0, complete: [] as { id: string; matchId: string }[], find: 0 };
  const deps: CompletionDeps = {
    isOnline: async () => options.online ?? true,
    capturedId: (key) => captured.get(key) ?? null,
    queuedMatch: async (key) => {
      const match = queued.find((q) => q.key === key);
      return match ? { error: match.error } : null;
    },
    syncQueue: async () => {
      calls.syncQueue++;
      for (const q of queued) if (q.syncsTo) captured.set(q.key, q.syncsTo);
      queued = queued.filter((q) => !q.syncsTo);
    },
    findServerMatch: async () => {
      calls.find++;
      if (options.findThrows) throw options.findThrows;
      return options.serverMatch ?? null;
    },
    completeMatch: async (r, matchId) => {
      calls.complete.push({ id: r.id, matchId });
      if (options.completeThrows) throw options.completeThrows;
    },
  };
  return { deps, calls };
}

const KEY = matchKey(REQUEST);

describe('matchKey', () => {
  it('ignores pair order but not duration', () => {
    const shuffled = { ...REQUEST, player_deck_pairs: [...REQUEST.player_deck_pairs].reverse() };
    expect(matchKey(shuffled)).toBe(KEY);
    expect(matchKey({ ...REQUEST, duration_seconds: 3601 })).not.toBe(KEY);
  });

  it('survives a JSON round trip (the queue stores matches as JSON)', () => {
    const withUndefined = { ...REQUEST, first_player_position: undefined };
    expect(matchKey(JSON.parse(JSON.stringify(withUndefined)))).toBe(matchKey(withUndefined));
  });
});

describe('classifyCompleteError', () => {
  it('retries network failures, server errors and auth', () => {
    expect(classifyCompleteError(new NetworkError()).type).toBe('retry');
    expect(classifyCompleteError(new HttpStatusError(503, 'Unavailable')).type).toBe('retry');
    expect(classifyCompleteError(new HttpStatusError(401, 'Unauthorized')).type).toBe('retry');
    expect(classifyCompleteError(new HttpStatusError(429, 'Too Many')).type).toBe('retry');
  });

  it('treats an already-completed table as done', () => {
    expect(classifyCompleteError(new HttpStatusError(400, '', 'This pod match is already completed'))).toEqual({ type: 'done' });
  });

  it('gives up on other client errors with the API detail', () => {
    expect(classifyCompleteError(new HttpStatusError(400, '', 'Round 2 is not the current round (3)'))).toEqual({
      type: 'failed',
      message: 'Round 2 is not the current round (3)',
    });
    expect(classifyCompleteError(new HttpStatusError(404, '', 'Event not found')).type).toBe('failed');
    expect(classifyCompleteError(new HttpStatusError(403, '', 'You must be in this pod')).type).toBe('failed');
  });
});

describe('processCompletion', () => {
  it('does nothing offline', async () => {
    const { deps, calls } = fakeDeps({ online: false, queued: [{ key: KEY, error: null, syncsTo: 'm1' }] });
    const result = await processCompletion(record(), deps);
    expect(result).toEqual({ outcome: 'skipped', record: record() });
    expect(calls.syncQueue).toBe(0);
  });

  it('completes straight away when the match id is already known', async () => {
    const { deps, calls } = fakeDeps();
    expect(await processCompletion(record({ serverMatchId: 'm9' }), deps)).toEqual({ outcome: 'completed' });
    expect(calls.complete).toEqual([{ id: 'c1', matchId: 'm9' }]);
  });

  it('uses an id the queue captured while syncing elsewhere', async () => {
    const { deps, calls } = fakeDeps({ captured: { [KEY]: 'm2' } });
    expect((await processCompletion(record(), deps)).outcome).toBe('completed');
    expect(calls.syncQueue).toBe(0);
    expect(calls.complete[0].matchId).toBe('m2');
  });

  it('syncs the queue when the match is still queued, then completes', async () => {
    const { deps, calls } = fakeDeps({ queued: [{ key: KEY, error: null, syncsTo: 'm3' }] });
    expect((await processCompletion(record(), deps)).outcome).toBe('completed');
    expect(calls.syncQueue).toBe(1);
    expect(calls.complete[0].matchId).toBe('m3');
  });

  it('keeps waiting with the queue error when the queued match fails to sync', async () => {
    const { deps, calls } = fakeDeps({ queued: [{ key: KEY, error: 'Server error. Retrying...' }] });
    const result = await processCompletion(record(), deps);
    expect(result.outcome).toBe('waiting');
    if (result.outcome !== 'completed') {
      expect(result.record.lastError).toBe('Server error. Retrying...');
      expect(result.record.attempts).toBe(1);
      expect(result.record.serverMatchId).toBeNull();
    }
    expect(calls.complete).toHaveLength(0);
  });

  it('finds the match on the server when it left the queue unseen', async () => {
    const { deps, calls } = fakeDeps({ serverMatch: 'm4' });
    expect((await processCompletion(record(), deps)).outcome).toBe('completed');
    expect(calls.find).toBe(1);
    expect(calls.complete[0].matchId).toBe('m4');
  });

  it('fails when the match is neither queued nor on the server', async () => {
    const { deps } = fakeDeps({ serverMatch: null });
    const result = await processCompletion(record(), deps);
    expect(result.outcome).toBe('failed');
  });

  it('waits when the server lookup itself has no connection', async () => {
    const { deps } = fakeDeps({ findThrows: new NetworkError() });
    expect((await processCompletion(record(), deps)).outcome).toBe('waiting');
  });

  it('keeps the server id when complete-match must be retried', async () => {
    const { deps } = fakeDeps({ queued: [{ key: KEY, error: null, syncsTo: 'm5' }], completeThrows: new NetworkError() });
    const result = await processCompletion(record(), deps);
    expect(result.outcome).toBe('waiting');
    if (result.outcome !== 'completed') expect(result.record.serverMatchId).toBe('m5');
  });

  it('treats an already-completed table as finished', async () => {
    const { deps } = fakeDeps({ completeThrows: new HttpStatusError(400, '', 'This pod match is already completed') });
    expect((await processCompletion(record({ serverMatchId: 'm6' }), deps)).outcome).toBe('completed');
  });

  it('marks the record failed on a permanent error and then leaves it alone', async () => {
    const { deps, calls } = fakeDeps({ completeThrows: new HttpStatusError(400, '', 'Event is not active') });
    const first = await processCompletion(record({ serverMatchId: 'm7' }), deps);
    expect(first.outcome).toBe('failed');
    if (first.outcome === 'completed') throw new Error('unexpected');
    expect(first.record.lastError).toBe('Event is not active');
    const second = await processCompletion(first.record, deps);
    expect(second.outcome).toBe('skipped');
    expect(calls.complete).toHaveLength(1);
  });
});

describe('processAll and mergeProcessed', () => {
  it('drops completed records and keeps the rest in order', async () => {
    const other = { ...REQUEST, duration_seconds: 99 };
    const done = record({ id: 'a', serverMatchId: 'm1' });
    const stuck = record({ id: 'b', request: other });
    const { deps } = fakeDeps({ queued: [{ key: matchKey(other), error: 'No internet connection' }] });
    const processed = await processAll([done, stuck], deps);
    expect(processed.completed.map((r) => r.id)).toEqual(['a']);
    expect(processed.records.map((r) => r.id)).toEqual(['b']);
  });

  it('merges into the latest list without losing new records or listener-stamped ids', () => {
    const a = record({ id: 'a' });
    const b = record({ id: 'b' });
    const c = record({ id: 'c' });
    const latest = [a, { ...b, serverMatchId: 'stamped' }, c];
    const merged = mergeProcessed(latest, { completed: [a], records: [{ ...b, attempts: 1, lastError: 'x' }] });
    expect(merged.map((r) => r.id)).toEqual(['b', 'c']);
    expect(merged[0]).toMatchObject({ attempts: 1, serverMatchId: 'stamped' });
  });
});

describe('applyCreatedMatch', () => {
  it('stamps the server id on the matching waiting record only', () => {
    const mine = record({ id: 'a' });
    const unrelated = record({ id: 'b', request: { ...REQUEST, winner_player_id: 'p1', winner_deck_id: 'd1' } });
    const next = applyCreatedMatch([mine, unrelated], { match: REQUEST, id: 'srv' });
    expect(next[0].serverMatchId).toBe('srv');
    expect(next[1].serverMatchId).toBeNull();
  });

  it("doesn't overwrite an id already known", () => {
    const next = applyCreatedMatch([record({ serverMatchId: 'first' })], { match: REQUEST, id: 'second' });
    expect(next[0].serverMatchId).toBe('first');
  });
});

describe('isSameMatch', () => {
  const server = (overrides: Partial<MatchResponse> = {}): MatchResponse => ({
    id: 'srv',
    created_at: '2026-10-20T20:00:00Z',
    duration_seconds: 3600,
    event_id: null,
    event_round: null,
    first_player_position: null,
    match_date: '2026-10-20',
    pod_id: 'pod',
    winner_player_id: 'p2',
    winner_deck_id: 'd2',
    players: REQUEST.player_deck_pairs.map((p) => ({
      player_id: p.player_id,
      deck_id: p.deck_id,
      player_name: p.player_id,
      deck_name: p.deck_id,
      deck_colors: [],
      borrowed_from_player_id: null,
      borrowed_from_player_name: null,
      commander_image_url: null,
      eliminated_by_player_id: null,
      elimination_order: null,
      elimination_type: null,
      elo_after: null,
      elo_change: null,
      is_winner: p.player_id === 'p2',
    })),
    ...overrides,
  });

  it('matches on players, decks, winner, date and duration', () => {
    expect(isSameMatch(server(), REQUEST, 'e1')).toBe(true);
    expect(isSameMatch(server({ duration_seconds: 10 }), REQUEST, 'e1')).toBe(false);
    expect(isSameMatch(server({ match_date: '2026-10-19' }), REQUEST, 'e1')).toBe(false);
    expect(isSameMatch(server({ winner_player_id: 'p1' }), REQUEST, 'e1')).toBe(false);
    expect(isSameMatch(server({ players: server().players.slice(1) }), REQUEST, 'e1')).toBe(false);
  });

  it('accepts a match already linked to this event but not to another', () => {
    expect(isSameMatch(server({ event_id: 'e1' }), REQUEST, 'e1')).toBe(true);
    expect(isSameMatch(server({ event_id: 'other' }), REQUEST, 'e1')).toBe(false);
  });
});

describe('storage', () => {
  it('round-trips and drops malformed entries', () => {
    const records = [record()];
    expect(deserializeCompletions(serializeCompletions(records))).toEqual(records);
    expect(deserializeCompletions('[{"id":1}, null]')).toEqual([]);
    expect(deserializeCompletions('not json')).toEqual([]);
    expect(deserializeCompletions(null)).toEqual([]);
  });

  it('finds the record for a table', () => {
    const records = [record()];
    expect(pendingForPod(records, 'e1', 2, 1)?.id).toBe('c1');
    expect(pendingForPod(records, 'e1', 3, 1)).toBeUndefined();
  });
});
