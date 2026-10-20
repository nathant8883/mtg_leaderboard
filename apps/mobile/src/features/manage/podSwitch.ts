import { authSwitchPodMutation } from '@podpal/api-client/query';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { useAuth } from '@/lib/auth/AuthProvider';

/**
 * After the current pod changes (switch, create, leave, delete): reload the
 * profile for its current_pod_id, then refetch every query, since nearly all
 * of them are scoped to the current pod.
 */
export function useAfterPodChange() {
  const { refreshPlayer } = useAuth();
  const queryClient = useQueryClient();
  return useCallback(async () => {
    await refreshPlayer();
    await queryClient.invalidateQueries();
  }, [refreshPlayer, queryClient]);
}

export function useSwitchPod() {
  const afterPodChange = useAfterPodChange();
  return useMutation({
    ...authSwitchPodMutation(),
    onSuccess: afterPodChange,
  });
}
