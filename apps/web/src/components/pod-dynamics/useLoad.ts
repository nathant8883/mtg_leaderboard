import { useQuery } from '@tanstack/react-query';
import { useCallback, useId } from 'react';

import { usePod } from '../../contexts/PodContext';
import { PRIVATE, podKey } from '../../services/queryCache';

export interface Loaded<T> {
  /** Null until the request has answered, and after it failed with nothing kept. */
  data: T | null;
  loading: boolean;
  failed: boolean;
  /** Asks again. */
  retry: () => void;
}

export interface LoadOptions {
  /** False keeps the answer in memory only, never on the device (decklists). */
  onDevice?: boolean;
}

/**
 * Runs a request when its inputs change and again on `retry`.
 *
 * With a `name`, the answer is kept in the app's saved data under the current pod, the name and
 * the inputs: it shows straight away the next time, even after a restart, while the request runs
 * again behind it and replaces it when it answers. Without one, nothing is kept.
 */
export function useLoad<T>(load: () => Promise<T>, inputs: readonly unknown[], name?: string, options: LoadOptions = {}): Loaded<T> {
  const { currentPod } = usePod();
  const instance = useId();
  const kept = Boolean(name);
  const query = useQuery({
    queryKey: kept ? podKey(currentPod?.id, 'load', name, ...inputs) : ['load', instance, ...inputs],
    queryFn: load,
    meta: kept && options.onDevice !== false ? undefined : PRIVATE,
    ...(kept ? {} : { gcTime: 0 }),
  });

  const { refetch } = query;
  const retry = useCallback(() => {
    void refetch();
  }, [refetch]);

  const has = query.data !== undefined;
  return {
    data: has ? (query.data as T) : null,
    loading: !has && (query.isPending || query.isFetching),
    // A kept answer stays on screen when asking again fails
    failed: !has && query.isError && !query.isFetching,
    retry,
  };
}
