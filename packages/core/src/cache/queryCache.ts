/**
 * The saved API data both apps keep on the device (TanStack Query, persisted). Screens draw what
 * was saved at once and ask the server again behind it.
 */

/** How long saved data lasts on the device, so screens open at once (and offline) after weeks away */
export const CACHE_MAX_AGE = 30 * 24 * 60 * 60 * 1000;

/** How long an answer counts as fresh: within it, coming back to a screen does not ask again */
export const CACHE_STALE_TIME = 30_000;

/** How often, at most, the cache is written to the device while answers arrive */
export const CACHE_SAVE_THROTTLE = 2000;

/** The QueryClient's query defaults */
export const CACHE_QUERY_DEFAULTS = {
  staleTime: CACHE_STALE_TIME,
  // Must be at least CACHE_MAX_AGE or queries are dropped before they're persisted. Not
  // CACHE_MAX_AGE itself: 30 days is past the longest timer a browser keeps (2^31 - 1 ms, about
  // 24.8 days), so the timer fires at once and every saved query is dropped as it is read back.
  gcTime: Infinity,
  retry: 2,
} as const;
