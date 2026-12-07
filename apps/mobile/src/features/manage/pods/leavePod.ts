import type { PodSummary } from '@podpal/api-client';
import { router } from 'expo-router';

import { apiErrorMessage } from '@/features/manage/apiError';
import { confirmDestructive } from '@/features/manage/confirm';
import { useDeletePod, useLeavePod } from '@/features/manage/pods/podMutations';
import { useAfterPodChange } from '@/features/manage/podSwitch';
import { showToast } from '@/ui';

/**
 * The way out of a pod: its creator deletes it, everyone else leaves it. Both ask first, and
 * both end on home, which is the welcome screen once no pod is left.
 */
export function useLeaveOrDeletePod(pod: PodSummary | undefined, onAsked?: () => void) {
  const leave = useLeavePod();
  const remove = useDeletePod();
  const afterPodChange = useAfterPodChange();

  const gone = (said: string) => {
    showToast(said);
    router.dismissTo('/');
  };

  const askLeave = () => {
    if (!pod) return;
    confirmDestructive(`Leave ${pod.name}?`, 'Leave pod', () =>
      leave.mutate(
        { path: { pod_id: pod.id } },
        { onSuccess: () => gone(`Left ${pod.name}`), onError: (error) => showToast(apiErrorMessage(error, "Couldn't leave the pod")) },
      ),
    );
  };

  const askDelete = () => {
    if (!pod) return;
    confirmDestructive(`Delete ${pod.name}?`, 'Delete pod', async () => {
      try {
        await remove.mutateAsync({ path: { pod_id: pod.id } });
        // The API moves the profile to another of your pods, or to none
        await afterPodChange();
        gone(`${pod.name} deleted`);
      } catch (error) {
        showToast(apiErrorMessage(error, "Couldn't delete the pod"));
      }
    });
  };

  const creator = !!pod?.is_creator;
  return {
    label: creator ? 'Delete pod' : 'Leave pod',
    busy: leave.isPending || remove.isPending,
    ask: () => {
      onAsked?.();
      if (creator) askDelete();
      else askLeave();
    },
  };
}
