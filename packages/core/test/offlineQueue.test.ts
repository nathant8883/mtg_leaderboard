import { beforeEach, describe, expect, it } from 'vitest';
import {
  createOfflineQueue,
  calculateBackoff,
  classifyHttpError,
  getErrorStrategy,
  shouldRetry,
  DEDUPLICATION_WINDOW_MS,
  ERROR_STRATEGIES,
  INTERRUPTED_SYNC_MESSAGE,
  MAX_BACKOFF_MS,
  STUCK_SYNCING_THRESHOLD_MS,
  type QueueError,
  type QueueStatus,
} from '../src';
import {
  DECKS,
  FakeHttp,
  HttpStatusError,
  MemoryStorage,
  NetworkError,
  PLAYERS,
  matchRequest,
  nodeHasher,
} from './fakes';

let clock: number;
let storage: MemoryStorage;
let http: FakeHttp;
let sleeps: number[];
let logs: string[];
let ids: number;

function makeQueue() {
  return createOfflineQueue({
    storage,
    http,
    hasher: nodeHasher,
    generateId: () => `local-${++ids}`,
    now: () => clock,
    sleep: async (ms) => {
      sleeps.push(ms);
      http.calls.push(`sleep:${ms}`);
      clock += ms;
    },
    logger: {
      log: (...args) => logs.push(args.join(' ')),
      warn: (...args) => logs.push(args.join(' ')),
      error: (...args) => logs.push(args.join(' ')),
    },
  });
}

let queue: ReturnType<typeof makeQueue>;

beforeEach(() => {
  clock = 1_000_000;
  storage = new MemoryStorage();
  http = new FakeHttp();
  sleeps = [];
  logs = [];
  ids = 0;
  queue = makeQueue();
});

describe('addMatch', () => {
  it('queues a pending match with snapshots, hash and generated id', async () => {
    const queued = await queue.addMatch(matchRequest(), PLAYERS, DECKS);
    expect(queued).toEqual({
      id: 'local-1',
      matchData: matchRequest(),
      metadata: {
        queuedAt: 1_000_000,
        playerSnapshots: [
          { id: 'p1', name: 'Alice' },
          { id: 'p2', name: 'Bob' },
          { id: 'p3', name: 'Cara' },
        ],
        deckSnapshots: [
          { id: 'd1', name: 'Atraxa' },
          { id: 'd2', name: 'Krenko' },
          { id: 'd3', name: 'Edgar' },
        ],
      },
      status: 'pending',
      retryCount: 0,
      hash: expect.stringMatching(/^[0-9a-f]{64}$/),
    });
    expect(await storage.get('local-1')).toEqual(queued);
  });

  it('falls back to Unknown names for unknown ids', async () => {
    const queued = await queue.addMatch(matchRequest(), [], []);
    expect(queued!.metadata.playerSnapshots[0]).toEqual({ id: 'p1', name: 'Unknown Player' });
    expect(queued!.metadata.deckSnapshots[0]).toEqual({ id: 'd1', name: 'Unknown Deck' });
  });

  it('rejects a duplicate within the dedupe window', async () => {
    await queue.addMatch(matchRequest(), PLAYERS, DECKS);
    clock += DEDUPLICATION_WINDOW_MS - 1;
    // Same content, different pair order and duration: still a duplicate
    const dup = matchRequest({ player_deck_pairs: [...matchRequest().player_deck_pairs].reverse(), duration_seconds: 5 });
    expect(await queue.addMatch(dup, PLAYERS, DECKS)).toBeNull();
    expect(await storage.count()).toBe(1);
  });

  it('accepts the same match again once the window has passed', async () => {
    await queue.addMatch(matchRequest(), PLAYERS, DECKS);
    clock += DEDUPLICATION_WINDOW_MS; // queuedAt must be strictly after the cutoff
    expect(await queue.addMatch(matchRequest(), PLAYERS, DECKS)).not.toBeNull();
    expect(await storage.count()).toBe(2);
  });

  it('accepts a different match inside the window', async () => {
    await queue.addMatch(matchRequest(), PLAYERS, DECKS);
    expect(await queue.addMatch(matchRequest({ winner_player_id: 'p2', winner_deck_id: 'd2' }), PLAYERS, DECKS)).not.toBeNull();
  });

  it('a legacy entry without a hash never counts as a duplicate', async () => {
    const queued = await queue.addMatch(matchRequest(), PLAYERS, DECKS);
    await storage.update(queued!.id, { hash: undefined });
    expect(await queue.addMatch(matchRequest(), PLAYERS, DECKS)).not.toBeNull();
  });
});

describe('syncMatch', () => {
  it('validates players and decks, creates the match, and removes it from the queue', async () => {
    const queued = await queue.addMatch(matchRequest(), PLAYERS, DECKS);
    const progress: QueueStatus[] = [];
    let serverId = '';

    const ok = await queue.syncMatch(queued!.id, {
      onProgress: s => progress.push(s),
      onSuccess: id => { serverId = id; },
    });

    expect(ok).toBe(true);
    expect(serverId).toBe('server-1');
    expect(progress).toEqual(['syncing']);
    expect(http.calls).toEqual(['player:p1', 'player:p2', 'player:p3', 'deck:d1', 'deck:d2', 'deck:d3', 'create:p1']);
    expect(await storage.count()).toBe(0);
  });

  it('checks each distinct id once', async () => {
    const queued = await queue.addMatch(
      matchRequest({ player_deck_pairs: [{ player_id: 'p1', deck_id: 'd1' }, { player_id: 'p2', deck_id: 'd1' }] }),
      PLAYERS,
      DECKS,
    );
    await queue.syncMatch(queued!.id);
    expect(http.calls.filter(c => c.startsWith('deck:'))).toEqual(['deck:d1']);
  });

  it('returns false for an unknown id', async () => {
    expect(await queue.syncMatch('nope')).toBe(false);
  });

  it('reports a conflict when players or decks were deleted, without creating or counting a retry', async () => {
    const queued = await queue.addMatch(matchRequest(), PLAYERS, DECKS);
    http.missingPlayers.add('p2');
    http.missingDecks.add('d3');
    http.missingDecks.add('d1');
    const errors: QueueError[] = [];
    const progress: QueueStatus[] = [];

    clock += 10;
    const ok = await queue.syncMatch(queued!.id, { onError: e => errors.push(e), onProgress: s => progress.push(s) });

    expect(ok).toBe(false);
    expect(http.calls.some(c => c.startsWith('create'))).toBe(false);
    expect(errors).toEqual([{ code: 404, message: 'Players deleted: Bob. Decks deleted: Atraxa, Edgar', timestamp: clock }]);
    expect(progress).toEqual(['syncing', 'error']);
    const stored = await storage.get(queued!.id);
    expect(stored).toMatchObject({ status: 'error', retryCount: 0, lastError: errors[0] });
    expect(stored!.metadata.submittedAt).toBe(clock);
  });

  it('uses the raw id when no snapshot name exists', async () => {
    const queued = await queue.addMatch(matchRequest(), PLAYERS, DECKS);
    await storage.update(queued!.id, { metadata: { ...queued!.metadata, playerSnapshots: [] } });
    http.missingPlayers.add('p3');
    const errors: QueueError[] = [];
    await queue.syncMatch(queued!.id, { onError: e => errors.push(e) });
    expect(errors[0].message).toBe('Players deleted: p3');
  });

  it('a non-404 error from an existence check is a regular sync failure', async () => {
    const queued = await queue.addMatch(matchRequest(), PLAYERS, DECKS);
    http.existsError = new HttpStatusError(401, 'Not authenticated');
    const errors: QueueError[] = [];
    expect(await queue.syncMatch(queued!.id, { onError: e => errors.push(e) })).toBe(false);
    expect(http.calls).toEqual(['player:p1']);
    expect(errors[0]).toMatchObject({ code: 401, message: 'Not authenticated' });
    expect((await storage.get(queued!.id))!.retryCount).toBe(1);
  });

  describe('failures per error class', () => {
    const cases: Array<{ name: string; error: unknown; code: number; message: string; retry: boolean; userAction?: string }> = [
      { name: '400', error: new HttpStatusError(400, 'Bad pairs'), code: 400, message: 'Bad pairs', retry: false, userAction: 'edit' },
      { name: '401', error: new HttpStatusError(401), code: 401, message: 'Status 401', retry: false, userAction: 'reauth' },
      { name: '404', error: new HttpStatusError(404, 'Not found'), code: 404, message: 'Not found', retry: false, userAction: 'remove' },
      { name: '409', error: new HttpStatusError(409, 'Exists'), code: 409, message: 'Exists', retry: false, userAction: 'resolve' },
      { name: '429', error: new HttpStatusError(429), code: 429, message: 'Status 429', retry: true },
      { name: '500', error: new HttpStatusError(500, 'Boom'), code: 500, message: 'Boom', retry: true },
      { name: '503', error: new HttpStatusError(503), code: 503, message: 'Status 503', retry: true },
      { name: 'network', error: new NetworkError(), code: 0, message: 'No internet connection', retry: true },
      { name: 'unknown 418 (falls back to 500)', error: new HttpStatusError(418), code: 418, message: 'Status 418', retry: true },
      { name: 'plain Error', error: new Error('kaput'), code: 500, message: 'kaput', retry: true },
    ];

    for (const c of cases) {
      it(c.name, async () => {
        const queued = await queue.addMatch(matchRequest(), PLAYERS, DECKS);
        http.createErrors = [c.error];
        const errors: QueueError[] = [];
        const progress: QueueStatus[] = [];

        const ok = await queue.syncMatch(queued!.id, { onError: e => errors.push(e), onProgress: s => progress.push(s) });

        expect(ok).toBe(false);
        expect(errors).toEqual([{ code: c.code, message: c.message, timestamp: clock }]);
        expect(progress).toEqual(['syncing', 'error']);
        expect(await storage.get(queued!.id)).toMatchObject({ status: 'error', retryCount: 1, lastError: errors[0] });
        if (c.retry) {
          expect(logs.some(l => l.includes('Will retry match local-1 in 2000ms (attempt 2/'))).toBe(true);
        } else {
          expect(logs).toContain(`[OfflineQueue] Match local-1 requires user action: ${c.userAction}`);
        }
      });
    }
  });

  it('stops planning retries once a class runs out of attempts', async () => {
    const queued = await queue.addMatch(matchRequest(), PLAYERS, DECKS);
    // 500 allows 3 attempts
    for (let i = 0; i < 3; i++) {
      http.createErrors = [new HttpStatusError(500)];
      await queue.syncMatch(queued!.id);
    }
    expect((await storage.get(queued!.id))!.retryCount).toBe(3);
    expect(logs.filter(l => l.includes('Will retry'))).toHaveLength(2);
    expect(logs.at(-1)).toBe('[OfflineQueue] Match local-1 requires user action: undefined');
  });

  it('a successful retry clears the error by removing the match', async () => {
    const queued = await queue.addMatch(matchRequest(), PLAYERS, DECKS);
    http.createErrors = [new NetworkError()];
    await queue.syncMatch(queued!.id);
    expect(await queue.syncMatch(queued!.id)).toBe(true);
    expect(await storage.count()).toBe(0);
  });
});

describe('retry policy', () => {
  it('backoff doubles from 1s and caps at 30s', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 20].map(calculateBackoff)).toEqual([1000, 2000, 4000, 8000, 16000, 30000, 30000, 30000]);
    expect(MAX_BACKOFF_MS).toBe(30000);
  });

  it('maxAttempts per class', () => {
    expect(shouldRetry(getErrorStrategy(429), 4)).toBe(true);
    expect(shouldRetry(getErrorStrategy(429), 5)).toBe(false);
    expect(shouldRetry(getErrorStrategy(500), 2)).toBe(true);
    expect(shouldRetry(getErrorStrategy(500), 3)).toBe(false);
    expect(shouldRetry(getErrorStrategy(503), 4)).toBe(true);
    expect(shouldRetry(getErrorStrategy(503), 5)).toBe(false);
    expect(shouldRetry(getErrorStrategy('network'), 10_000)).toBe(true);
    for (const code of [400, 401, 404, 409]) {
      expect(shouldRetry(getErrorStrategy(code), 0)).toBe(false);
    }
    expect(getErrorStrategy(418)).toBe(ERROR_STRATEGIES[500]);
  });

  it('classifyHttpError reads the common HTTP client error shape', () => {
    expect(classifyHttpError(new HttpStatusError(422, 'Invalid'))).toEqual({ code: 422, message: 'Invalid' });
    expect(classifyHttpError({ response: { status: 502 } })).toEqual({ code: 502, message: 'Server error' });
    expect(classifyHttpError(new NetworkError())).toEqual({ code: 'network', message: 'No internet connection' });
    expect(classifyHttpError({})).toEqual({ code: 500, message: 'Unknown error' });
  });
});

describe('recoverStuckMatches', () => {
  it('flips old syncing matches to an actionable error, leaving in-flight ones', async () => {
    const old = await queue.addMatch(matchRequest(), PLAYERS, DECKS);
    const fresh = await queue.addMatch(matchRequest({ winner_player_id: 'p2' }), PLAYERS, DECKS);
    const pending = await queue.addMatch(matchRequest({ winner_player_id: 'p3' }), PLAYERS, DECKS);

    await storage.update(old!.id, { status: 'syncing' }); // no submittedAt: falls back to queuedAt
    clock += STUCK_SYNCING_THRESHOLD_MS;
    await queue.updateMatchStatus(fresh!.id, 'syncing'); // submittedAt = now
    clock += 1;

    expect(await queue.recoverStuckMatches()).toBe(1);
    expect(await storage.get(old!.id)).toMatchObject({
      status: 'error',
      lastError: { code: 0, message: INTERRUPTED_SYNC_MESSAGE, timestamp: clock },
    });
    expect((await storage.get(fresh!.id))!.status).toBe('syncing');
    expect((await storage.get(pending!.id))!.status).toBe('pending');
  });

  it('runs before getPendingMatches and getPendingCount, which include every status', async () => {
    const a = await queue.addMatch(matchRequest(), PLAYERS, DECKS);
    clock += 5;
    const b = await queue.addMatch(matchRequest({ winner_player_id: 'p2' }), PLAYERS, DECKS);
    await storage.update(a!.id, { status: 'syncing' });
    clock += STUCK_SYNCING_THRESHOLD_MS + 10;

    expect(await queue.getPendingCount()).toBe(2);
    expect((await storage.get(a!.id))!.status).toBe('error');

    await storage.update(a!.id, { status: 'syncing' });
    const pending = await queue.getPendingMatches();
    expect(pending.map(m => m.id)).toEqual([a!.id, b!.id]); // oldest first
    expect(pending[0].status).toBe('error');
  });

  it('a sync interrupted mid-flight is recovered later', async () => {
    const queued = await queue.addMatch(matchRequest(), PLAYERS, DECKS);
    // syncMatch's first step, after which the app is killed before finishing
    await queue.updateMatchStatus(queued!.id, 'syncing');
    clock += STUCK_SYNCING_THRESHOLD_MS - 1;
    expect(await queue.recoverStuckMatches()).toBe(0);
    clock += 1;
    expect(await queue.recoverStuckMatches()).toBe(1);
  });
});

describe('syncAll', () => {
  it('reports zero work when the queue is empty', async () => {
    const results: Array<[number, number]> = [];
    await queue.syncAll({ onComplete: (s, f) => results.push([s, f]) });
    expect(results).toEqual([[0, 0]]);
  });

  it('syncs oldest first, strictly one at a time, and reports progress', async () => {
    await queue.addMatch(matchRequest({ winner_player_id: 'p1' }), PLAYERS, DECKS);
    clock += 1;
    await queue.addMatch(matchRequest({ winner_player_id: 'p2' }), PLAYERS, DECKS);
    clock += 1;
    await queue.addMatch(matchRequest({ winner_player_id: 'p3' }), PLAYERS, DECKS);

    let inFlight = 0;
    let maxInFlight = 0;
    http.onCreate = async () => {
      inFlight++;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await new Promise(resolve => setTimeout(resolve, 5));
      inFlight--;
    };
    http.createErrors = [undefined, new HttpStatusError(500)];

    const progress: Array<[number, number]> = [];
    const complete: Array<[number, number]> = [];
    await queue.syncAll({ onProgress: (c, t) => progress.push([c, t]), onComplete: (s, f) => complete.push([s, f]) });

    expect(maxInFlight).toBe(1);
    expect(http.calls.filter(c => c.startsWith('create'))).toEqual(['create:p1', 'create:p2', 'create:p3']);
    // Each match's checks finish before the next match starts
    const createIdx = http.calls.indexOf('create:p1');
    expect(http.calls.slice(0, createIdx + 1)).toEqual(['player:p1', 'player:p2', 'player:p3', 'deck:d1', 'deck:d2', 'deck:d3', 'create:p1']);
    expect(progress).toEqual([[1, 3], [2, 3], [3, 3]]);
    expect(complete).toEqual([[2, 1]]);
    expect(sleeps).toEqual([]);
  });

  it('waits the backoff for each previously failed match before retrying it', async () => {
    const a = await queue.addMatch(matchRequest({ winner_player_id: 'p1' }), PLAYERS, DECKS);
    clock += 1;
    const b = await queue.addMatch(matchRequest({ winner_player_id: 'p2' }), PLAYERS, DECKS);
    clock += 1;
    await queue.addMatch(matchRequest({ winner_player_id: 'p3' }), PLAYERS, DECKS);
    await storage.update(a!.id, { retryCount: 1, status: 'error' });
    await storage.update(b!.id, { retryCount: 7, status: 'error' });

    await queue.syncAll();

    expect(sleeps).toEqual([2000, 30000]);
    const creates = http.calls.filter(c => c.startsWith('create') || c.startsWith('sleep'));
    expect(creates).toEqual(['sleep:2000', 'create:p1', 'sleep:30000', 'create:p2', 'create:p3']);
  });

  it('retries even non-retryable errors (strategy only affects logging)', async () => {
    const a = await queue.addMatch(matchRequest(), PLAYERS, DECKS);
    http.createErrors = [new HttpStatusError(400)];
    await queue.syncMatch(a!.id);
    await queue.syncAll();
    expect(sleeps).toEqual([2000]);
    expect(await storage.count()).toBe(0);
  });

  it('a second run started while one is going joins it: each game is posted once', async () => {
    await queue.addMatch(matchRequest({ winner_player_id: 'p1' }), PLAYERS, DECKS);
    clock += 1;
    await queue.addMatch(matchRequest({ winner_player_id: 'p2' }), PLAYERS, DECKS);
    http.onCreate = () => new Promise(resolve => setTimeout(resolve, 5));

    // Two "online" events arriving together
    const complete: Array<[string, number, number]> = [];
    const progress: Array<[string, number, number]> = [];
    await Promise.all([
      queue.syncAll({ onProgress: (c, t) => progress.push(['first', c, t]), onComplete: (s, f) => complete.push(['first', s, f]) }),
      queue.syncAll({ onProgress: (c, t) => progress.push(['second', c, t]), onComplete: (s, f) => complete.push(['second', s, f]) }),
    ]);

    expect(http.calls.filter(c => c.startsWith('create'))).toEqual(['create:p1', 'create:p2']);
    expect(await storage.count()).toBe(0);
    // Both callers hear how the one run went
    expect(complete).toEqual([['first', 2, 0], ['second', 2, 0]]);
    expect(progress).toEqual([['first', 1, 2], ['second', 1, 2], ['first', 2, 2], ['second', 2, 2]]);
  });

  it('a run that was joined also syncs a game queued after it began', async () => {
    await queue.addMatch(matchRequest({ winner_player_id: 'p1' }), PLAYERS, DECKS);
    let release: () => void = () => {};
    http.onCreate = () => new Promise<void>(resolve => { release = resolve; });

    const first = queue.syncAll();
    // Let the first run reach the server with p1, then queue another game and ask again
    await new Promise(resolve => setTimeout(resolve, 5));
    http.onCreate = null;
    clock += 1;
    await queue.addMatch(matchRequest({ winner_player_id: 'p2' }), PLAYERS, DECKS);
    const complete: Array<[number, number]> = [];
    const second = queue.syncAll({ onComplete: (s, f) => complete.push([s, f]) });
    release();
    await Promise.all([first, second]);

    expect(http.calls.filter(c => c.startsWith('create'))).toEqual(['create:p1', 'create:p2']);
    expect(await storage.count()).toBe(0);
    expect(complete).toEqual([[2, 0]]);
  });

  it('a run after one has finished is a run of its own', async () => {
    await queue.addMatch(matchRequest({ winner_player_id: 'p1' }), PLAYERS, DECKS);
    http.createErrors = [new HttpStatusError(500)];
    await queue.syncAll();
    await queue.syncAll();
    expect(http.calls.filter(c => c.startsWith('create'))).toEqual(['create:p1', 'create:p1']);
    expect(await storage.count()).toBe(0);
  });

  it('syncMatch on a game that is already on its way joins that attempt', async () => {
    const a = await queue.addMatch(matchRequest({ winner_player_id: 'p1' }), PLAYERS, DECKS);
    http.onCreate = () => new Promise(resolve => setTimeout(resolve, 5));
    const synced: string[] = [];
    const results = await Promise.all([
      queue.syncAll(),
      queue.syncMatch(a!.id, { onSuccess: (id) => synced.push(id) }),
      queue.syncMatch(a!.id),
    ]);
    expect(http.calls.filter(c => c.startsWith('create'))).toEqual(['create:p1']);
    expect(results.slice(1)).toEqual([true, true]);
    expect(synced).toEqual(['server-1']);
  });

  it('fires onAllSynced once the queue empties, not before', async () => {
    let fired = 0;
    queue.onAllSynced(() => fired++);
    queue.onAllSynced(() => fired++);

    await queue.addMatch(matchRequest({ winner_player_id: 'p1' }), PLAYERS, DECKS);
    clock += 1;
    await queue.addMatch(matchRequest({ winner_player_id: 'p2' }), PLAYERS, DECKS);

    const fireCountsAtProgress: number[] = [];
    await queue.syncAll({ onProgress: () => fireCountsAtProgress.push(fired) });
    expect(fireCountsAtProgress).toEqual([0, 2]);
    expect(fired).toBe(2);
  });

  it('does not fire onAllSynced while failures remain, and clearSyncedCallbacks unregisters', async () => {
    let fired = 0;
    queue.onAllSynced(() => fired++);
    await queue.addMatch(matchRequest({ winner_player_id: 'p1' }), PLAYERS, DECKS);
    clock += 1;
    await queue.addMatch(matchRequest({ winner_player_id: 'p2' }), PLAYERS, DECKS);
    http.createErrors = [new NetworkError()];
    await queue.syncAll();
    expect(fired).toBe(0);

    queue.clearSyncedCallbacks();
    await queue.syncAll();
    expect(await storage.count()).toBe(0);
    expect(fired).toBe(0);
  });
});

describe('housekeeping', () => {
  it('deleteMatch removes without firing onAllSynced; clearAll empties', async () => {
    let fired = 0;
    queue.onAllSynced(() => fired++);
    const a = await queue.addMatch(matchRequest(), PLAYERS, DECKS);
    await queue.addMatch(matchRequest({ winner_player_id: 'p2' }), PLAYERS, DECKS);
    await queue.deleteMatch(a!.id);
    expect((await queue.getAllMatches()).map(m => m.matchData.winner_player_id)).toEqual(['p2']);
    await queue.clearAll();
    expect(await queue.getPendingCount()).toBe(0);
    expect(fired).toBe(0);
  });

  it('updateMatchStatus stamps submittedAt and removes lastError when none is given', async () => {
    const a = await queue.addMatch(matchRequest(), PLAYERS, DECKS);
    await queue.updateMatchStatus(a!.id, 'error', { code: 500, message: 'x', timestamp: 1 });
    clock += 50;
    await queue.updateMatchStatus(a!.id, 'pending');
    const stored = await storage.get(a!.id);
    expect(stored!.status).toBe('pending');
    expect('lastError' in stored!).toBe(false);
    expect(stored!.metadata.submittedAt).toBe(clock);
  });

  it('updateMatchStatus and incrementRetryCount ignore unknown ids', async () => {
    await queue.updateMatchStatus('nope', 'error');
    await queue.incrementRetryCount('nope');
    expect(await storage.count()).toBe(0);
  });
});
