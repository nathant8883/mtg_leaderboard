/**
 * QueueStorage (from @podpal/core) on SQLite. Each queued match is one row:
 * the indexed fields as columns plus the whole record as JSON.
 *
 * Takes the small slice of expo-sqlite's SQLiteDatabase it uses, so tests can
 * run it against Node's built-in SQLite.
 */
import type { QueuedMatch, QueueStatus, QueueStorage } from '@podpal/core';

type BindValue = string | number | null;

export interface SqlDatabase {
  execAsync(source: string): Promise<void>;
  runAsync(source: string, params: BindValue[]): Promise<unknown>;
  getFirstAsync<T>(source: string, params: BindValue[]): Promise<T | null>;
  getAllAsync<T>(source: string, params: BindValue[]): Promise<T[]>;
}

const TABLE = 'queued_matches';

export const QUEUE_SCHEMA = `
CREATE TABLE IF NOT EXISTS ${TABLE} (
  id TEXT PRIMARY KEY NOT NULL,
  status TEXT NOT NULL,
  hash TEXT,
  queued_at INTEGER NOT NULL,
  data TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ${TABLE}_status ON ${TABLE} (status);
CREATE INDEX IF NOT EXISTS ${TABLE}_hash ON ${TABLE} (hash);
`;

interface Row {
  data: string;
}

function parse(row: Row): QueuedMatch {
  return JSON.parse(row.data) as QueuedMatch;
}

/**
 * Dexie semantics for `update`: merge `changes` into the record, and a key set
 * to `undefined` removes that field.
 */
export function applyChanges(match: QueuedMatch, changes: Partial<QueuedMatch>): QueuedMatch {
  const next: Record<string, unknown> = { ...match };
  for (const [key, value] of Object.entries(changes)) {
    if (value === undefined) delete next[key];
    else next[key] = value;
  }
  return next as unknown as QueuedMatch;
}

export function createSqliteQueueStorage(db: SqlDatabase): QueueStorage {
  let ready: Promise<void> | null = null;
  const init = () => (ready ??= db.execAsync(QUEUE_SCHEMA));

  async function write(match: QueuedMatch, insert: boolean) {
    const sql = insert
      ? `INSERT INTO ${TABLE} (id, status, hash, queued_at, data) VALUES (?, ?, ?, ?, ?)`
      : `UPDATE ${TABLE} SET status = ?, hash = ?, queued_at = ?, data = ? WHERE id = ?`;
    const values: BindValue[] = [match.status, match.hash ?? null, match.metadata.queuedAt, JSON.stringify(match)];
    await db.runAsync(sql, insert ? [match.id, ...values] : [...values, match.id]);
  }

  async function get(id: string): Promise<QueuedMatch | undefined> {
    await init();
    const row = await db.getFirstAsync<Row>(`SELECT data FROM ${TABLE} WHERE id = ?`, [id]);
    return row ? parse(row) : undefined;
  }

  async function all(where = '', params: BindValue[] = []): Promise<QueuedMatch[]> {
    await init();
    const rows = await db.getAllAsync<Row>(`SELECT data FROM ${TABLE} ${where} ORDER BY queued_at`, params);
    return rows.map(parse);
  }

  return {
    async add(match) {
      await init();
      // INSERT (not upsert) so a duplicate id fails, as Dexie's add does
      await write(match, true);
    },
    get,
    async update(id, changes) {
      const match = await get(id);
      if (!match) return;
      await write(applyChanges(match, changes), false);
    },
    async delete(id) {
      await init();
      await db.runAsync(`DELETE FROM ${TABLE} WHERE id = ?`, [id]);
    },
    getAll: () => all(),
    getByStatus: (status: QueueStatus) => all('WHERE status = ?', [status]),
    getByHash: (hash: string) => all('WHERE hash = ?', [hash]),
    async count() {
      await init();
      const row = await db.getFirstAsync<{ n: number }>(`SELECT COUNT(*) AS n FROM ${TABLE}`, []);
      return row?.n ?? 0;
    },
    async clear() {
      await init();
      await db.runAsync(`DELETE FROM ${TABLE}`, []);
    },
  };
}
