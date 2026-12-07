import type { CreateMatchRequest } from '../types/match';
import type {
  QueuedMatch,
  QueueStatus,
  QueueError,
  SyncMatchOptions,
  SyncAllOptions,
  PlayerSnapshot,
  DeckSnapshot,
} from '../types/queue';
import { generateMatchHash, DEDUPLICATION_WINDOW_MS, type Hasher } from './matchHash';
import {
  calculateBackoff,
  classifyHttpError,
  getErrorStrategy,
  shouldRetry,
  type ClassifiedError,
} from './errors';

/**
 * Persistent store for queued matches (IndexedDB on web).
 * `update` merges `changes` into the stored record; a key set to `undefined`
 * removes that field (Dexie semantics).
 */
export interface QueueStorage {
  add(match: QueuedMatch): Promise<void>;
  get(id: string): Promise<QueuedMatch | undefined>;
  update(id: string, changes: Partial<QueuedMatch>): Promise<void>;
  delete(id: string): Promise<void>;
  getAll(): Promise<QueuedMatch[]>;
  getByStatus(status: QueueStatus): Promise<QueuedMatch[]>;
  getByHash(hash: string): Promise<QueuedMatch[]>;
  count(): Promise<number>;
  clear(): Promise<void>;
}

/**
 * The server calls the queue needs. Errors thrown from these are classified
 * with `classifyError` (default: `classifyHttpError`).
 */
export interface QueueHttp {
  createMatch(match: CreateMatchRequest): Promise<{ id?: string }>;
  /** Resolve false if the player is gone (404); throw on any other failure */
  playerExists(id: string): Promise<boolean>;
  /** Resolve false if the deck is gone (404); throw on any other failure */
  deckExists(id: string): Promise<boolean>;
}

export interface QueueLogger {
  log(...args: unknown[]): void;
  warn(...args: unknown[]): void;
  error(...args: unknown[]): void;
}

export interface OfflineQueueDeps {
  storage: QueueStorage;
  http: QueueHttp;
  hasher: Hasher;
  generateId: () => string;
  sleep: (ms: number) => Promise<void>;
  now?: () => number;
  logger?: QueueLogger;
  classifyError?: (error: unknown) => ClassifiedError;
}

/** Minimal player/deck shapes used to snapshot names at queue time */
export interface NamedEntity {
  id?: string;
  name: string;
}

/**
 * How long a match may sit in 'syncing' before its label is recovered.
 *
 * A match is set to 'syncing' at the start of syncMatch and cleared (synced or
 * 'error') when it finishes. If the app is closed/reloaded mid-sync (common on
 * mobile — the phone is backgrounded right after a game), it's stranded in
 * 'syncing'. getPendingMatches/getPendingCount surface every queued match
 * regardless of status, so such a match is always visible; this threshold only
 * controls when its label flips from a "Syncing…" spinner to a clear, actionable
 * "interrupted — Republish" error. Kept comfortably above a normal create
 * round-trip so a genuinely in-flight sync is never mislabeled.
 */
export const STUCK_SYNCING_THRESHOLD_MS = 30 * 1000;

export const INTERRUPTED_SYNC_MESSAGE =
  'Sync was interrupted before it finished. Tap Republish to try again, or Remove if this match already shows in your history.';

/** How one attempt to post a queued match ended */
type SyncAttempt = { ok: true; serverId: string } | { ok: false; error?: QueueError };

/** A syncAll run and everyone waiting on it */
interface SyncRun {
  listeners: SyncAllOptions[];
  /** Set when another syncAll call joined during the current pass */
  joined: boolean;
  done: Promise<void>;
}

const noopLogger: QueueLogger = { log() {}, warn() {}, error() {} };

export type OfflineQueue = ReturnType<typeof createOfflineQueue>;

export function createOfflineQueue(deps: OfflineQueueDeps) {
  const {
    storage,
    http,
    hasher,
    generateId,
    sleep,
    now = () => Date.now(),
    logger = noopLogger,
    classifyError = classifyHttpError,
  } = deps;

  /**
   * Callbacks to be invoked when all matches are synced
   * Used for service worker updates and other cleanup
   */
  const allSyncedCallbacks: Array<() => void> = [];

  /** Attempts on their way to the server, by queued match id (see syncMatch) */
  const attempts = new Map<string, Promise<SyncAttempt>>();

  /** The syncAll run in progress, if there is one */
  let run: SyncRun | null = null;

  /**
   * Add a new match to the offline queue
   *
   * - Creates content hash for deduplication
   * - Checks for duplicate submissions within the dedupe window
   * - Stores player/deck snapshots for historical accuracy
   *
   * @returns The queued match with generated ID, or null if duplicate detected
   */
  async function addMatch(
    matchData: CreateMatchRequest,
    players: NamedEntity[],
    decks: NamedEntity[]
  ): Promise<QueuedMatch | null> {
    const hash = await generateMatchHash(matchData, hasher);

    // Check for duplicates within deduplication window
    const cutoffTime = now() - DEDUPLICATION_WINDOW_MS;
    const existingMatch = (await storage.getByHash(hash))
      .find(match => match.metadata.queuedAt > cutoffTime);

    if (existingMatch) {
      logger.log('[OfflineQueue] Duplicate match detected, skipping:', existingMatch.id);
      return null;
    }

    const playerSnapshots: PlayerSnapshot[] = matchData.player_deck_pairs.map(pair => {
      const player = players.find(p => p.id === pair.player_id);
      return {
        id: pair.player_id,
        name: player?.name || 'Unknown Player',
      };
    });

    const deckSnapshots: DeckSnapshot[] = matchData.player_deck_pairs.map(pair => {
      const deck = decks.find(d => d.id === pair.deck_id);
      return {
        id: pair.deck_id,
        name: deck?.name || 'Unknown Deck',
      };
    });

    const queuedMatch: QueuedMatch = {
      id: generateId(),
      matchData,
      metadata: {
        queuedAt: now(),
        playerSnapshots,
        deckSnapshots,
      },
      status: 'pending',
      retryCount: 0,
      hash,
    };

    await storage.add(queuedMatch);
    logger.log('[OfflineQueue] Match queued:', queuedMatch.id);

    return queuedMatch;
  }

  /**
   * Recover matches orphaned in 'syncing' status.
   *
   * If a sync was interrupted (app closed/reloaded mid-request), the match is
   * left in 'syncing'. This flips any sufficiently-old 'syncing' match to
   * 'error' with an actionable message so it can be republished or removed.
   * In-flight syncs (recent submittedAt) are left untouched.
   *
   * @returns Number of matches recovered
   */
  async function recoverStuckMatches(): Promise<number> {
    const timestamp = now();
    const stuck = await storage.getByStatus('syncing');

    let recovered = 0;
    for (const match of stuck) {
      const lastAttempt = match.metadata.submittedAt ?? match.metadata.queuedAt;
      if (timestamp - lastAttempt < STUCK_SYNCING_THRESHOLD_MS) continue; // still in flight

      const recoveryError: QueueError = {
        code: 0,
        message: INTERRUPTED_SYNC_MESSAGE,
        timestamp,
      };
      await storage.update(match.id, { status: 'error', lastError: recoveryError });
      recovered++;
    }

    if (recovered > 0) {
      logger.log(`[OfflineQueue] Recovered ${recovered} stuck match(es) from 'syncing'`);
    }
    return recovered;
  }

  /**
   * Get all matches still waiting to sync, oldest first.
   *
   * The queue only ever holds UNSYNCED matches — successful ones are deleted in
   * markSynced — so every queued match is "pending sync" regardless of its retry
   * status, including one interrupted mid-sync.
   */
  async function getPendingMatches(): Promise<QueuedMatch[]> {
    await recoverStuckMatches();
    const all = await storage.getAll();
    return all.sort((a, b) => a.metadata.queuedAt - b.metadata.queuedAt);
  }

  /** Get all matches regardless of status */
  async function getAllMatches(): Promise<QueuedMatch[]> {
    return await storage.getAll();
  }

  /**
   * Mark a match as successfully synced and remove from queue.
   * Fires the onAllSynced callbacks if the queue is now empty.
   */
  async function markSynced(id: string, serverId?: string): Promise<void> {
    await storage.delete(id);
    logger.log('[OfflineQueue] Match synced and removed:', id, serverId ? `-> ${serverId}` : '');

    const remaining = await storage.count();
    if (remaining === 0) {
      logger.log('[OfflineQueue] All matches synced, invoking callbacks');
      allSyncedCallbacks.forEach(callback => callback());
    }
  }

  /** Delete a match from the queue (user-initiated removal) */
  async function deleteMatch(id: string): Promise<void> {
    await storage.delete(id);
    logger.log('[OfflineQueue] Match deleted:', id);
  }

  /** Update match status and error information; also stamps metadata.submittedAt */
  async function updateMatchStatus(id: string, status: QueueStatus, error?: QueueError): Promise<void> {
    const match = await storage.get(id);
    if (!match) return;

    const updatedMetadata = { ...match.metadata, submittedAt: now() };
    await storage.update(id, {
      status,
      lastError: error,
      metadata: updatedMetadata,
    });
  }

  async function incrementRetryCount(id: string): Promise<void> {
    const match = await storage.get(id);
    if (match) {
      await storage.update(id, { retryCount: match.retryCount + 1 });
    }
  }

  /**
   * Sync a single match to the server
   *
   * - ID-based conflict detection (validates players/decks still exist)
   * - Error strategy lookup for different status codes
   * - Automatic retry count tracking
   *
   * @returns True if sync succeeded, false otherwise
   */
  async function syncMatch(id: string, options?: SyncMatchOptions): Promise<boolean> {
    // One attempt per match at a time. A second call for a match that is already on its way to
    // the server (two "online" events together, Retry pressed during a sync) joins that attempt
    // and hears its outcome; it never posts the match again.
    const underway = attempts.get(id);
    if (underway) {
      options?.onProgress?.('syncing');
      const outcome = await underway;
      if (outcome.ok) {
        options?.onSuccess?.(outcome.serverId);
      } else if (outcome.error) {
        options?.onError?.(outcome.error);
        options?.onProgress?.('error');
      }
      return outcome.ok;
    }

    const attempt = attemptSync(id, options);
    attempts.set(id, attempt);
    try {
      return (await attempt).ok;
    } finally {
      attempts.delete(id);
    }
  }

  async function attemptSync(id: string, options?: SyncMatchOptions): Promise<SyncAttempt> {
    const match = await storage.get(id);
    if (!match) {
      logger.error('[OfflineQueue] Match not found:', id);
      return { ok: false };
    }

    await updateMatchStatus(id, 'syncing');
    options?.onProgress?.('syncing');

    try {
      // Step 1: Conflict Detection - Validate all player IDs and deck IDs still exist.
      // Checks run one at a time; a non-404 failure aborts into the catch below.
      const playerIds = new Set(match.matchData.player_deck_pairs.map(p => p.player_id));
      const deckIds = new Set(match.matchData.player_deck_pairs.map(p => p.deck_id));

      const missingPlayers: string[] = [];
      const missingDecks: string[] = [];

      for (const playerId of playerIds) {
        if (!(await http.playerExists(playerId))) {
          const snapshot = match.metadata.playerSnapshots.find(p => p.id === playerId);
          missingPlayers.push(snapshot?.name || playerId);
        }
      }

      for (const deckId of deckIds) {
        if (!(await http.deckExists(deckId))) {
          const snapshot = match.metadata.deckSnapshots.find(d => d.id === deckId);
          missingDecks.push(snapshot?.name || deckId);
        }
      }

      if (missingPlayers.length > 0 || missingDecks.length > 0) {
        const errorParts: string[] = [];
        if (missingPlayers.length > 0) {
          errorParts.push(`Players deleted: ${missingPlayers.join(', ')}`);
        }
        if (missingDecks.length > 0) {
          errorParts.push(`Decks deleted: ${missingDecks.join(', ')}`);
        }

        // Conflicts don't count as a retry attempt
        const conflictError: QueueError = {
          code: 404,
          message: errorParts.join('. '),
          timestamp: now(),
        };

        await updateMatchStatus(id, 'error', conflictError);
        options?.onError?.(conflictError);
        options?.onProgress?.('error');

        logger.warn('[OfflineQueue] Conflict detected for match:', id, conflictError.message);
        return { ok: false, error: conflictError };
      }

      // Step 2: Attempt to sync with server (all IDs validated)
      const response = await http.createMatch(match.matchData);

      await markSynced(id, response.id);
      options?.onSuccess?.(response.id || '');
      logger.log('[OfflineQueue] Match synced successfully:', id, '-> server ID:', response.id);

      return { ok: true, serverId: response.id || '' };

    } catch (error) {
      logger.error('[OfflineQueue] Sync failed for match:', id, error);

      await incrementRetryCount(id);
      const updatedMatch = await storage.get(id);
      const retryCount = updatedMatch?.retryCount || 0;

      const { code: errorCode, message: errorMessage } = classifyError(error);
      const strategy = getErrorStrategy(errorCode);

      const queueError: QueueError = {
        code: typeof errorCode === 'number' ? errorCode : 0,
        message: errorMessage,
        timestamp: now(),
      };

      await updateMatchStatus(id, 'error', queueError);
      options?.onError?.(queueError);
      options?.onProgress?.('error');

      // The decision is only logged: syncAll retries every queued match
      // (with backoff) regardless of strategy.
      if (shouldRetry(strategy, retryCount)) {
        const delay = calculateBackoff(retryCount);
        logger.log(`[OfflineQueue] Will retry match ${id} in ${delay}ms (attempt ${retryCount + 1}/${strategy.maxAttempts})`);
      } else {
        logger.log(`[OfflineQueue] Match ${id} requires user action: ${strategy.userAction}`);
      }

      return { ok: false, error: queueError };
    }
  }

  /**
   * Sync all pending matches, one at a time (never in parallel), waiting the
   * backoff delay before any match that has failed before. Continues past
   * individual failures.
   *
   * Only one run goes at a time. A call made while a run is going joins it:
   * it resolves when that run does and its callbacks hear the same progress
   * and result. A run that was joined looks once more for matches queued
   * after it began, so the later caller's matches are not left behind; no
   * match is attempted twice in one run.
   */
  function syncAll(options?: SyncAllOptions): Promise<void> {
    if (run) {
      if (options) run.listeners.push(options);
      run.joined = true;
      return run.done;
    }
    const started: SyncRun = { listeners: options ? [options] : [], joined: false, done: Promise.resolve() };
    run = started;
    started.done = runSync(started).finally(() => {
      if (run === started) run = null;
    });
    return started.done;
  }

  async function runSync(state: SyncRun): Promise<void> {
    const attempted = new Set<string>();
    let succeeded = 0;
    let failed = 0;

    for (;;) {
      const batch = (await getPendingMatches()).filter(match => !attempted.has(match.id));

      if (batch.length === 0) {
        if (attempted.size === 0) logger.log('[OfflineQueue] No pending matches to sync');
        break;
      }

      logger.log(`[OfflineQueue] Syncing ${batch.length} pending matches`);
      state.joined = false;
      const total = attempted.size + batch.length;

      for (const match of batch) {
        attempted.add(match.id);

        if (match.retryCount > 0) {
          const delay = calculateBackoff(match.retryCount);
          logger.log(`[OfflineQueue] Waiting ${delay}ms before retrying match ${match.id}`);
          await sleep(delay);
        }

        const success = await syncMatch(match.id);

        if (success) {
          succeeded++;
        } else {
          failed++;
        }

        for (const listener of [...state.listeners]) listener.onProgress?.(attempted.size, total);
      }

      // Nobody asked again while this pass ran: what it saw is all there is to do
      if (!state.joined) break;
    }

    if (attempted.size > 0) logger.log(`[OfflineQueue] Sync complete: ${succeeded} succeeded, ${failed} failed`);
    for (const listener of [...state.listeners]) listener.onComplete?.(succeeded, failed);
  }

  /** Register a callback to be invoked when the queue becomes empty after a sync */
  function onAllSynced(callback: () => void): void {
    allSyncedCallbacks.push(callback);
  }

  function clearSyncedCallbacks(): void {
    allSyncedCallbacks.length = 0;
  }

  /** Number of queued (unsynced) matches */
  async function getPendingCount(): Promise<number> {
    await recoverStuckMatches();
    return await storage.count();
  }

  /** Clear all matches from queue (use with caution!) */
  async function clearAll(): Promise<void> {
    await storage.clear();
    logger.log('[OfflineQueue] All matches cleared');
  }

  return {
    addMatch,
    recoverStuckMatches,
    getPendingMatches,
    getAllMatches,
    markSynced,
    deleteMatch,
    updateMatchStatus,
    incrementRetryCount,
    syncMatch,
    syncAll,
    onAllSynced,
    clearSyncedCallbacks,
    getPendingCount,
    clearAll,
  };
}
