import { useCallback, useEffect, useState, type ReactNode } from 'react';

import { routes } from '../../routes';
import { Button, EmptyState, type IconName } from '../../ui';

export interface Loaded<T> {
  /** Null until the request has answered, and after it failed. */
  data: T | null;
  loading: boolean;
  failed: boolean;
  /** Asks again. */
  retry: () => void;
}

/**
 * Runs a request when its inputs change and again on `retry`. An answer that arrives after the
 * inputs changed again is dropped.
 */
export function useLoad<T>(load: () => Promise<T>, inputs: readonly unknown[]): Loaded<T> {
  const [state, setState] = useState<{ data: T | null; loading: boolean; failed: boolean }>({ data: null, loading: true, failed: false });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let stale = false;
    setState({ data: null, loading: true, failed: false });
    load().then(
      (data) => {
        if (!stale) setState({ data, loading: false, failed: false });
      },
      (error) => {
        console.error('Error loading:', error);
        if (!stale) setState({ data: null, loading: false, failed: true });
      },
    );
    return () => {
      stale = true;
    };
    // The caller names what the request depends on
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...inputs, attempt]);

  const retry = useCallback(() => setAttempt((count) => count + 1), []);
  return { ...state, retry };
}

/** A request under way. */
export function Loading() {
  return (
    <div className="grid place-items-center py-10">
      <span className="pp-spinner" role="status" aria-label="Loading" />
    </div>
  );
}

/** A request that failed with nothing to show from before: not the same as having nothing. */
export function LoadFailed({ onRetry, className }: { onRetry: () => void; className?: string }) {
  return (
    <EmptyState title="Couldn't load" className={className}>
      <Button size="s" onClick={onRetry}>
        Try again
      </Button>
    </EmptyState>
  );
}

/** Nothing to count yet: the way to a game. */
export function NoGames({ icon = 'd20', title = 'No games yet', className }: { icon?: IconName; title?: ReactNode; className?: string }) {
  return (
    <EmptyState icon={icon} title={title} className={className}>
      <Button size="s" to={routes.matchTracker()}>
        New game
      </Button>
    </EmptyState>
  );
}
