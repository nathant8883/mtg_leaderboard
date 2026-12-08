import { useCallback, useEffect, useState } from 'react';

export interface Loaded<T> {
  /** Null until the request has answered, and after it failed with nothing kept. */
  data: T | null;
  loading: boolean;
  failed: boolean;
  /** Asks again. */
  retry: () => void;
}

// Answers kept for the life of the page, so going back to a tab shows what it had at once
const kept = new Map<string, unknown>();

/**
 * Runs a request when its inputs change and again on `retry`. An answer that arrives after the
 * inputs changed again is dropped.
 *
 * With a `name`, the last answer for the same name and inputs is kept and shown straight away
 * the next time, while the request runs again behind it and replaces it when it answers.
 */
export function useLoad<T>(load: () => Promise<T>, inputs: readonly unknown[], name?: string): Loaded<T> {
  const key = name ? `${name}|${JSON.stringify(inputs)}` : null;
  const [state, setState] = useState<{ data: T | null; loading: boolean; failed: boolean }>(() => {
    const cached = key && kept.has(key) ? (kept.get(key) as T) : null;
    return { data: cached, loading: cached === null, failed: false };
  });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let stale = false;
    const cached = key && kept.has(key) ? (kept.get(key) as T) : null;
    setState(cached !== null ? { data: cached, loading: false, failed: false } : { data: null, loading: true, failed: false });
    load().then(
      (data) => {
        if (key) kept.set(key, data);
        if (!stale) setState({ data, loading: false, failed: false });
      },
      (error) => {
        console.error('Error loading:', error);
        // A kept answer stays on screen when asking again fails
        if (!stale && cached === null) setState({ data: null, loading: false, failed: true });
      },
    );
    return () => {
      stale = true;
    };
    // The caller names what the request depends on
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key ?? JSON.stringify(inputs), attempt]);

  const retry = useCallback(() => setAttempt((count) => count + 1), []);
  return { ...state, retry };
}
