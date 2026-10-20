import { seasonsListAllSeasonsOptions } from '@podpal/api-client/query';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

/**
 * Pull-to-refresh over a screen's queries (plus the season list). The spinner
 * tracks the user's pull only, not background refetches.
 */
export function usePullToRefresh(queries: { refetch: () => Promise<unknown> }[]) {
  const queryClient = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: seasonsListAllSeasonsOptions().queryKey }),
        ...queries.map((q) => q.refetch()),
      ]);
    } finally {
      setRefreshing(false);
    }
  };

  return { refreshing, onRefresh: () => void onRefresh() };
}
