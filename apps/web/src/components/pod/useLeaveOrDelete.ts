import { useAuth } from '../../contexts/AuthContext';
import { usePod } from '../../contexts/PodContext';
import { podApi, type Pod } from '../../services/api';
import { hold, podHeldKey } from '../../services/held';
import { useAdmin } from '../../pages/admin/adminStore';

/**
 * Leave pod and Delete pod, at once with Undo. The pod is gone from every list straight away; when
 * it was the current one the pod context moves on to the next, or to none, and Undo comes back to it.
 */
export function useLeaveOrDelete(): (kind: 'leave' | 'delete', pod: Pod) => void {
  const { currentPod, switchPod, refreshPods } = usePod();
  const { refreshPlayer } = useAuth();
  const { patch } = useAdmin();

  return (kind, pod) => {
    const id = pod.id!;
    const wasCurrent = currentPod?.id === id;
    hold(podHeldKey(id), {
      message: kind === 'leave' ? `Left ${pod.name}` : `${pod.name} deleted`,
      failed: kind === 'leave' ? "Couldn't leave the pod" : "Couldn't delete the pod",
      run: () => (kind === 'leave' ? podApi.leave(id) : podApi.delete(id)),
      restore: () => {
        if (wasCurrent) switchPod(id).catch((error) => console.error('Error going back to the pod:', error));
      },
      after: async () => {
        if (kind === 'delete') patch((now) => ({ ...now, pods: now.pods?.filter((one) => one.id !== id) }));
        await Promise.all([refreshPods(), refreshPlayer()]);
      },
    });
  };
}
