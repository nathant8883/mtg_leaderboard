import Dexie, { type Table } from 'dexie';
import { v4 as uuidv4 } from 'uuid';
import { createOfflineQueue, type QueuedMatch, type QueueHttp, type QueueStorage } from '@podpal/core';
import { matchApi, playerApi, deckApi } from './api';
import { webCryptoHasher } from '../utils/matchHash';

export { ERROR_STRATEGIES } from '@podpal/core';

/**
 * Dexie database for offline queue.
 * Name, version and schema must stay as-is: existing users have queued matches in it.
 */
class OfflineQueueDB extends Dexie {
  queuedMatches!: Table<QueuedMatch, string>;

  constructor() {
    super('OfflineQueueDB');

    // Define schema
    this.version(1).stores({
      queuedMatches: 'id, status, hash, metadata.queuedAt',
    });
  }
}

// Singleton database instance
const db = new OfflineQueueDB();

const dexieStorage: QueueStorage = {
  async add(match) {
    await db.queuedMatches.add(match);
  },
  get: (id) => db.queuedMatches.get(id),
  async update(id, changes) {
    await db.queuedMatches.update(id, changes);
  },
  delete: (id) => db.queuedMatches.delete(id),
  getAll: () => db.queuedMatches.toArray(),
  getByStatus: (status) => db.queuedMatches.where('status').equals(status).toArray(),
  getByHash: (hash) => db.queuedMatches.where('hash').equals(hash).toArray(),
  count: () => db.queuedMatches.count(),
  clear: () => db.queuedMatches.clear(),
};

/** Resolve false on 404; let anything else (401, 500, network) propagate */
async function existsUnless404(fetch: () => Promise<unknown>): Promise<boolean> {
  try {
    await fetch();
    return true;
  } catch (error) {
    if ((error as { response?: { status?: number } } | null)?.response?.status === 404) return false;
    throw error;
  }
}

const http: QueueHttp = {
  createMatch: (match) => matchApi.create(match),
  playerExists: (id) => existsUnless404(() => playerApi.getById(id)),
  deckExists: (id) => existsUnless404(() => deckApi.getById(id)),
};

/**
 * Offline queue service for managing match sync
 */
export const offlineQueue = createOfflineQueue({
  storage: dexieStorage,
  http,
  hasher: webCryptoHasher,
  generateId: uuidv4,
  sleep: (ms) => new Promise(resolve => setTimeout(resolve, ms)),
  logger: console,
});

export default offlineQueue;
