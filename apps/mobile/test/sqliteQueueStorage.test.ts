import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import {
  createOfflineQueue,
  DEDUPLICATION_WINDOW_MS,
  INTERRUPTED_SYNC_MESSAGE,
  STUCK_SYNCING_THRESHOLD_MS,
  type CreateMatchRequest,
  type QueuedMatch,
  type QueueHttp,
  type QueueStorage,
} from '@podpal/core';
import { beforeEach, describe, expect, it } from 'vitest';

import { applyChanges, createSqliteQueueStorage, type SqlDatabase } from '@/features/tracker/queue/sqliteQueueStorage';
import { HttpStatusError, NetworkError } from '@/features/tracker/queue/queueHttp';

/** expo-sqlite's async surface over Node's built-in SQLite */
function nodeSqlite(): SqlDatabase & { raw: DatabaseSync } {
  const raw = new DatabaseSync(':memory:');
  return {
    raw,
    async execAsync(source) {
      raw.exec(source);
    },
    async runAsync(source, params) {
      return raw.prepare(source).run(...params);
    },
    async getFirstAsync<T>(source: string, params: (string | number | null)[]) {
      return (raw.prepare(source).get(...params) as T | undefined) ?? null;
    },
    async getAllAsync<T>(source: string, params: (string | number | null)[]) {
      return raw.prepare(source).all(...params) as T[];
    },
  };
}

function queued(overrides: Partial<QueuedMatch> = {}): QueuedMatch {
  return {
    id: 'm1',
    matchData: {
      player_deck_pairs: [
        { player_id: 'p1', deck_id: 'd1' },
        { player_id: 'p2', deck_id: 'd2' },
      ],
      winner_player_id: 'p1',
      winner_deck_id: 'd1',
      match_date: '2026-10-20',
    },
    metadata: { queuedAt: 1000, playerSnapshots: [], deckSnapshots: [] },
    status: 'pending',
    retryCount: 0,
    hash: 'h1',
    ...overrides,
  };
}

let db: ReturnType<typeof nodeSqlite>;
let storage: QueueStorage;

beforeEach(() => {
  db = nodeSqlite();
  storage = createSqliteQueueStorage(db);
});

describe('createSqliteQueueStorage', () => {
  it('round-trips a record exactly', async () => {
    const match = queued({ lastError: { code: 500, message: 'boom', timestamp: 5 } });
    await storage.add(match);
    expect(await storage.get('m1')).toEqual(match);
    expect(await storage.get('missing')).toBeUndefined();
  });

  it('rejects a duplicate id on add, like Dexie', async () => {
    await storage.add(queued());
    await expect(storage.add(queued())).rejects.toThrow();
    expect(await storage.count()).toBe(1);
  });

  it('merges updates and deletes keys set to undefined', async () => {
    await storage.add(queued({ lastError: { code: 500, message: 'x', timestamp: 1 } }));
    await storage.update('m1', { status: 'error', retryCount: 2, lastError: undefined });
    const row = await storage.get('m1');
    expect(row?.status).toBe('error');
    expect(row?.retryCount).toBe(2);
    expect(row).not.toHaveProperty('lastError');
    expect(row?.hash).toBe('h1');
  });

  it('ignores updates to a missing id', async () => {
    await storage.update('nope', { status: 'error' });
    expect(await storage.count()).toBe(0);
  });

  it('keeps the indexed columns in step with the record', async () => {
    await storage.add(queued());
    await storage.update('m1', { status: 'syncing', hash: 'h2' });
    expect(await storage.getByStatus('syncing')).toHaveLength(1);
    expect(await storage.getByStatus('pending')).toHaveLength(0);
    expect(await storage.getByHash('h2')).toHaveLength(1);
    expect(await storage.getByHash('h1')).toHaveLength(0);
    const cols = db.raw.prepare('SELECT status, hash FROM queued_matches').get() as { status: string; hash: string };
    expect(cols).toEqual({ status: 'syncing', hash: 'h2' });
  });

  it('stores matches without a hash (older entries)', async () => {
    const match = queued();
    delete match.hash;
    await storage.add(match);
    expect(await storage.getByHash('h1')).toEqual([]);
    expect((await storage.get('m1'))?.hash).toBeUndefined();
  });

  it('lists, counts, deletes and clears', async () => {
    await storage.add(queued({ id: 'b', metadata: { queuedAt: 2, playerSnapshots: [], deckSnapshots: [] } }));
    await storage.add(queued({ id: 'a', metadata: { queuedAt: 1, playerSnapshots: [], deckSnapshots: [] } }));
    expect((await storage.getAll()).map((m) => m.id)).toEqual(['a', 'b']);
    expect(await storage.count()).toBe(2);
    await storage.delete('a');
    expect(await storage.count()).toBe(1);
    await storage.clear();
    expect(await storage.getAll()).toEqual([]);
  });

  it('persists across storage instances on the same database', async () => {
    await storage.add(queued());
    const reopened = createSqliteQueueStorage(db);
    expect(await reopened.get('m1')).toEqual(queued());
  });
});

describe('applyChanges', () => {
  it('does not mutate the input', () => {
    const match = queued();
    applyChanges(match, { status: 'error', hash: undefined });
    expect(match).toEqual(queued());
  });
});

describe('core offline queue on SQLite storage', () => {
  const hasher = { sha256Hex: async (s: string) => createHash('sha256').update(s, 'utf8').digest('hex') };
  const match: CreateMatchRequest = queued().matchData;
  let clock: number;
  let ids: number;
  let created: CreateMatchRequest[];
  let failNext: unknown[];

  const http: QueueHttp = {
    async createMatch(m) {
      const error = failNext.shift();
      if (error) throw error;
      created.push(m);
      return { id: `server-${created.length}` };
    },
    playerExists: async () => true,
    deckExists: async (id) => id !== 'gone',
  };

  function makeQueue() {
    return createOfflineQueue({
      storage,
      http,
      hasher,
      generateId: () => `local-${++ids}`,
      sleep: async () => {},
      now: () => clock,
    });
  }

  beforeEach(() => {
    clock = 1_000_000;
    ids = 0;
    created = [];
    failNext = [];
  });

  it('queues, dedupes within the window, and syncs', async () => {
    const queue = makeQueue();
    const first = await queue.addMatch(match, [{ id: 'p1', name: 'Alice' }], [{ id: 'd1', name: 'Deck' }]);
    expect(first?.metadata.playerSnapshots[0]).toEqual({ id: 'p1', name: 'Alice' });
    expect(await queue.addMatch(match, [], [])).toBeNull();

    clock += DEDUPLICATION_WINDOW_MS + 1;
    expect(await queue.addMatch(match, [], [])).not.toBeNull();
    expect(await queue.getPendingCount()).toBe(2);

    await queue.syncAll();
    expect(created).toHaveLength(2);
    expect(await queue.getPendingCount()).toBe(0);
  });

  it('keeps a failed match with its error and retries it later', async () => {
    const queue = makeQueue();
    const q = await queue.addMatch(match, [], []);
    failNext.push(new NetworkError());
    expect(await queue.syncMatch(q!.id)).toBe(false);
    const stored = await storage.get(q!.id);
    expect(stored?.status).toBe('error');
    expect(stored?.retryCount).toBe(1);
    expect(stored?.lastError?.code).toBe(0);

    await queue.syncAll();
    expect(await queue.getPendingCount()).toBe(0);
  });

  it('records HTTP errors from the client adapter by status', async () => {
    const queue = makeQueue();
    const q = await queue.addMatch(match, [], []);
    failNext.push(new HttpStatusError(400, 'Bad Request', 'Winner must be in match'));
    await queue.syncMatch(q!.id);
    expect((await storage.get(q!.id))?.lastError).toMatchObject({ code: 400, message: 'Winner must be in match' });
  });

  it('flags deleted decks as a conflict', async () => {
    const queue = makeQueue();
    const q = await queue.addMatch({ ...match, player_deck_pairs: [{ player_id: 'p1', deck_id: 'gone' }] }, [], [{ id: 'gone', name: 'Old Deck' }]);
    await queue.syncMatch(q!.id);
    expect((await storage.get(q!.id))?.lastError).toMatchObject({ code: 404, message: 'Decks deleted: Old Deck' });
  });

  it('recovers a match stranded in syncing', async () => {
    const queue = makeQueue();
    const q = await queue.addMatch(match, [], []);
    await queue.updateMatchStatus(q!.id, 'syncing');
    clock += STUCK_SYNCING_THRESHOLD_MS + 1;
    const [pending] = await queue.getPendingMatches();
    expect(pending.status).toBe('error');
    expect(pending.lastError?.message).toBe(INTERRUPTED_SYNC_MESSAGE);
  });
});
