import { createHash } from 'node:crypto';
import type { CreateMatchRequest, Hasher, QueuedMatch, QueueHttp, QueueStatus, QueueStorage } from '../src';

export const nodeHasher: Hasher = {
  async sha256Hex(input) {
    return createHash('sha256').update(input, 'utf8').digest('hex');
  },
};

/** In-memory QueueStorage with Dexie's update semantics (undefined deletes a key) */
export class MemoryStorage implements QueueStorage {
  rows = new Map<string, QueuedMatch>();

  async add(match: QueuedMatch) {
    if (this.rows.has(match.id)) throw new Error(`duplicate key ${match.id}`);
    this.rows.set(match.id, structuredClone(match));
  }
  async get(id: string) {
    const row = this.rows.get(id);
    return row && structuredClone(row);
  }
  async update(id: string, changes: Partial<QueuedMatch>) {
    const row = this.rows.get(id);
    if (!row) return;
    const next: Record<string, unknown> = { ...row };
    for (const [key, value] of Object.entries(changes)) {
      if (value === undefined) delete next[key];
      else next[key] = structuredClone(value);
    }
    this.rows.set(id, next as unknown as QueuedMatch);
  }
  async delete(id: string) {
    this.rows.delete(id);
  }
  async getAll() {
    return [...this.rows.values()].map(r => structuredClone(r));
  }
  async getByStatus(status: QueueStatus) {
    return (await this.getAll()).filter(r => r.status === status);
  }
  async getByHash(hash: string) {
    return (await this.getAll()).filter(r => r.hash === hash);
  }
  async count() {
    return this.rows.size;
  }
  async clear() {
    this.rows.clear();
  }
}

export class HttpStatusError extends Error {
  response: { status: number; statusText: string; data?: { detail?: string } };
  constructor(status: number, detail?: string) {
    super(`HTTP ${status}`);
    this.response = { status, statusText: `Status ${status}`, data: detail ? { detail } : {} };
  }
}

export class NetworkError extends Error {
  request = {};
  constructor() {
    super('Network Error');
  }
}

/** Scriptable fake server that records the order of calls */
export class FakeHttp implements QueueHttp {
  calls: string[] = [];
  missingPlayers = new Set<string>();
  missingDecks = new Set<string>();
  /** Errors to throw from createMatch, consumed in order */
  createErrors: unknown[] = [];
  /** Error to throw from every existence check */
  existsError: unknown = null;
  nextId = 1;
  /** Hook awaited inside createMatch, to observe concurrency */
  onCreate: (() => Promise<void>) | null = null;

  async createMatch(match: CreateMatchRequest) {
    this.calls.push(`create:${match.winner_player_id}`);
    if (this.onCreate) await this.onCreate();
    const error = this.createErrors.shift();
    if (error) throw error;
    return { id: `server-${this.nextId++}` };
  }
  async playerExists(id: string) {
    this.calls.push(`player:${id}`);
    if (this.existsError) throw this.existsError;
    return !this.missingPlayers.has(id);
  }
  async deckExists(id: string) {
    this.calls.push(`deck:${id}`);
    if (this.existsError) throw this.existsError;
    return !this.missingDecks.has(id);
  }
}

export function matchRequest(overrides: Partial<CreateMatchRequest> = {}): CreateMatchRequest {
  return {
    player_deck_pairs: [
      { player_id: 'p1', deck_id: 'd1' },
      { player_id: 'p2', deck_id: 'd2' },
      { player_id: 'p3', deck_id: 'd3' },
    ],
    winner_player_id: 'p1',
    winner_deck_id: 'd1',
    match_date: '2026-10-20',
    duration_seconds: 1500,
    ...overrides,
  };
}

export const PLAYERS = [
  { id: 'p1', name: 'Alice' },
  { id: 'p2', name: 'Bob' },
  { id: 'p3', name: 'Cara' },
];

export const DECKS = [
  { id: 'd1', name: 'Atraxa' },
  { id: 'd2', name: 'Krenko' },
  { id: 'd3', name: 'Edgar' },
];
