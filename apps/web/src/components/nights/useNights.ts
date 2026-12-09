import { useQuery } from '@tanstack/react-query';
import { useCallback } from 'react';

import { gameNightApi, type GameNight } from '../../services/api';
import { podKey } from '../../services/queryCache';

const NONE: GameNight[] = [];

/** A pod's game nights as the API lists them (upcoming and live first). Null while they load. */
export function useNights(podId: string | null | undefined) {
  const query = useQuery({
    queryKey: podKey(podId, 'nights'),
    queryFn: () => gameNightApi.getByPod(podId!),
    enabled: Boolean(podId),
  });
  const { refetch } = query;
  const reload = useCallback(async () => {
    await refetch();
  }, [refetch]);

  const nights: GameNight[] | null = podId ? (query.data ?? null) : NONE;

  return { nights, failed: Boolean(podId) && query.data === undefined && query.isError && !query.isFetching, reload };
}
