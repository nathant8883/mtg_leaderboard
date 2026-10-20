/**
 * Core's QueueHttp on the generated API client. The client resolves to
 * `{ data, error, response }` instead of throwing, so failures are rethrown in
 * the axios-like shape core's classifyHttpError understands:
 * `{ response: { status, statusText, data: { detail } } }` for HTTP errors and
 * `{ request }` (no response) for network failures.
 */
import type { CreateMatchRequest, QueueHttp } from '@podpal/core';

export interface ClientResult<T> {
  data?: T;
  error?: unknown;
  response?: { status: number; statusText?: string; ok?: boolean };
}

export class HttpStatusError extends Error {
  response: { status: number; statusText: string; data: { detail?: string } };
  constructor(status: number, statusText: string, detail?: string) {
    super(detail || `HTTP ${status}`);
    this.response = { status, statusText, data: detail ? { detail } : {} };
  }
}

export class NetworkError extends Error {
  request = {};
  constructor(cause?: unknown) {
    super('Network request failed');
    this.cause = cause;
  }
}

function detailOf(error: unknown): string | undefined {
  const detail = (error as { detail?: unknown } | null | undefined)?.detail;
  if (detail === undefined || detail === null) return undefined;
  return typeof detail === 'string' ? detail : JSON.stringify(detail);
}

/** Return the data of a successful call; throw an error core can classify otherwise */
export async function unwrap<T>(call: Promise<ClientResult<T>>): Promise<T> {
  let result: ClientResult<T>;
  try {
    result = await call;
  } catch (error) {
    throw new NetworkError(error);
  }
  const { response } = result;
  if (!response) throw new NetworkError(result.error);
  if (response.status < 200 || response.status >= 300) {
    throw new HttpStatusError(response.status, response.statusText ?? '', detailOf(result.error));
  }
  return result.data as T;
}

/** Resolve false on 404; rethrow anything else (401, 500, network) */
async function existsUnless404(call: Promise<ClientResult<unknown>>): Promise<boolean> {
  try {
    await unwrap(call);
    return true;
  } catch (error) {
    if (error instanceof HttpStatusError && error.response.status === 404) return false;
    throw error;
  }
}

/**
 * Event draft matches use "draft-<playerId>" deck ids, which the API accepts
 * on match create but which have no deck document, so never look them up.
 */
export function isDraftDeckId(id: string): boolean {
  return id.startsWith('draft-');
}

/** A match the queue just created on the server, with its server id */
export interface CreatedMatch {
  match: CreateMatchRequest;
  id: string;
}

type CreatedListener = (created: CreatedMatch) => void;

const createdListeners = new Set<CreatedListener>();
/** Recent creations, replayed to late subscribers (a sync can finish before they load) */
const recentCreated: CreatedMatch[] = [];
const RECENT_CREATED_LIMIT = 20;

/**
 * Be told whenever a queued match reaches the server, whichever code path
 * synced it. Recent creations from before subscribing are replayed first.
 */
export function onMatchCreated(listener: CreatedListener): () => void {
  recentCreated.forEach(listener);
  createdListeners.add(listener);
  return () => createdListeners.delete(listener);
}

function emitCreated(created: CreatedMatch) {
  recentCreated.push(created);
  if (recentCreated.length > RECENT_CREATED_LIMIT) recentCreated.shift();
  createdListeners.forEach((listener) => listener(created));
}

export interface QueueApi {
  createMatch(body: CreateMatchRequest): Promise<ClientResult<{ id?: string | null }>>;
  getPlayer(id: string): Promise<ClientResult<unknown>>;
  getDeck(id: string): Promise<ClientResult<unknown>>;
}

export function createQueueHttp(api: QueueApi): QueueHttp {
  return {
    async createMatch(match) {
      const created = await unwrap(api.createMatch(match));
      const id = created?.id ?? undefined;
      if (id) emitCreated({ match, id });
      return { id };
    },
    playerExists: (id) => existsUnless404(api.getPlayer(id)),
    deckExists: (id) => (isDraftDeckId(id) ? Promise.resolve(true) : existsUnless404(api.getDeck(id))),
  };
}
