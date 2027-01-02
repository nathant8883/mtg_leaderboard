import { authSwitchPod, podsDeletePod, podsLeavePod, type PodSummary } from '@podpal/api-client';
import { podAfter } from '@podpal/core';
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';

import { heldKey, holdRequest } from '@/features/admin/pendingDeletes';
import { apiErrorMessage } from '@/features/manage/apiError';
import { useUserPods } from '@/features/manage/pods/userPods';
import { useAuth } from '@/lib/auth/AuthProvider';
import { showToast } from '@/ui';

/**
 * The ways out of a pod: Leave and Delete, at once, with Undo in the toast. Out of the current pod,
 * home shows the next of mine, or Everyone when there is none; Undo makes this one current again.
 */
export function usePodExit(pod: PodSummary) {
  const { player, refreshPlayer } = useAuth();
  const queryClient = useQueryClient();
  const { pods } = useUserPods();
  const [busy, setBusy] = useState(false);

  const moveTo = async (podId: string) => {
    await authSwitchPod({ query: { pod_id: podId }, throwOnError: true });
    await refreshPlayer();
    void queryClient.invalidateQueries();
  };

  const out = async (way: 'leave' | 'delete') => {
    if (busy) return;
    const current = player?.current_pod_id === pod.id;
    const next = current ? podAfter(pods, pod.id) : null;
    const failed = way === 'leave' ? "Couldn't leave the pod" : "Couldn't delete the pod";
    if (next) {
      // Really moved there, so the server has nothing left to move when the request goes
      setBusy(true);
      try {
        await moveTo(next.id);
      } catch (problem) {
        showToast(apiErrorMessage(problem, failed));
        return;
      } finally {
        setBusy(false);
      }
    }
    if (current) router.dismissTo('/');
    else if (router.canGoBack()) router.back();
    else router.replace('/');
    const path = { pod_id: pod.id };
    holdRequest({
      keys: [heldKey(way === 'leave' ? 'myPod' : 'pod', pod.id), ...(current && !next ? [heldKey('current', pod.id)] : [])],
      message: way === 'leave' ? `Left ${pod.name}` : `${pod.name} deleted`,
      failed,
      run: () => (way === 'leave' ? podsLeavePod({ path, throwOnError: true }) : podsDeletePod({ path, throwOnError: true })),
      after: refreshPlayer,
      undo: next ? () => void moveTo(pod.id).catch((problem) => showToast(apiErrorMessage(problem, "Couldn't switch pods"))) : undefined,
    });
  };

  return { busy, leave: () => void out('leave'), remove: () => void out('delete') };
}
