import type { ErrorStrategy } from '../types/queue';

/**
 * Error handling strategies for different HTTP status codes and network errors
 */
export const ERROR_STRATEGIES: Record<number | string, ErrorStrategy> = {
  400: { retry: false, userAction: 'edit', message: 'Invalid match data. Please check your entries.' },
  401: { retry: false, userAction: 'reauth', message: 'Session expired. Please log in again.' },
  404: { retry: false, userAction: 'remove', message: 'Player or deck no longer exists.' },
  409: { retry: false, userAction: 'resolve', message: 'This match may already exist.' },
  429: { retry: true, backoff: 'exponential', message: 'Too many requests. Retrying...', maxAttempts: 5 },
  500: { retry: true, backoff: 'exponential', message: 'Server error. Retrying...', maxAttempts: 3 },
  503: { retry: true, backoff: 'exponential', message: 'Service unavailable. Retrying...', maxAttempts: 5 },
  network: { retry: true, backoff: 'exponential', message: 'No internet connection. Will retry when online.', maxAttempts: Infinity },
};

/**
 * Maximum backoff delay in milliseconds (30 seconds)
 */
export const MAX_BACKOFF_MS = 30 * 1000;

/**
 * Calculate exponential backoff delay
 * @param retryCount - Number of retries attempted
 * @returns Delay in milliseconds, capped at MAX_BACKOFF_MS
 */
export function calculateBackoff(retryCount: number): number {
  // Exponential backoff: 1s, 2s, 4s, 8s, 16s, 30s (max)
  return Math.min(1000 * Math.pow(2, retryCount), MAX_BACKOFF_MS);
}

/** Error code is an HTTP status, or 'network' when no response was received */
export type SyncErrorCode = number | 'network';

export interface ClassifiedError {
  code: SyncErrorCode;
  message: string;
}

interface HttpErrorLike {
  response?: { status: number; statusText?: string; data?: { detail?: unknown } };
  request?: unknown;
  message?: string;
}

/**
 * Classify a thrown error by the common HTTP-client shape (axios and friends):
 * `{ response: { status, data: { detail }, statusText } }` for HTTP errors,
 * `{ request }` with no response for network failures. Anything else is
 * treated as a 500.
 */
export function classifyHttpError(error: unknown): ClassifiedError {
  const err = (error ?? {}) as HttpErrorLike;
  if (err.response) {
    return {
      code: err.response.status,
      message: (err.response.data?.detail as string) || err.response.statusText || 'Server error',
    };
  }
  if (err.request) {
    return { code: 'network', message: 'No internet connection' };
  }
  return { code: 500, message: err.message || 'Unknown error' };
}

/** Strategy for an error code; unknown codes fall back to the 500 strategy */
export function getErrorStrategy(code: SyncErrorCode): ErrorStrategy {
  return ERROR_STRATEGIES[code] || ERROR_STRATEGIES[500];
}

/** Whether a failed sync with this strategy should be retried after `retryCount` attempts */
export function shouldRetry(strategy: ErrorStrategy, retryCount: number): boolean {
  return strategy.retry && (
    strategy.maxAttempts === Infinity || retryCount < (strategy.maxAttempts || 1)
  );
}
