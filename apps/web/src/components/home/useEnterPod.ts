import { useCallback, useEffect, useState } from 'react';

import { usePod } from '../../contexts/PodContext';

/**
 * Makes a pod the current one, including a pod joined a moment ago.
 *
 * The pod context's `switchPod` only takes a pod that was in its list when the calling
 * component last rendered, so a pod that has just been joined is switched to one render
 * later, once the refreshed list holds it.
 */
export function useEnterPod(): (podId: string) => Promise<void> {
  const { userPods, currentPod, switchPod, refreshPods } = usePod();
  const [wanted, setWanted] = useState<string | null>(null);

  useEffect(() => {
    if (!wanted) return;
    if (currentPod?.id === wanted) {
      setWanted(null);
      return;
    }
    if (!userPods.some((pod) => pod.id === wanted)) return;
    setWanted(null);
    switchPod(wanted).catch((error) => console.error('Error entering pod:', error));
  }, [wanted, userPods, currentPod?.id, switchPod]);

  return useCallback(
    async (podId: string) => {
      await refreshPods();
      setWanted(podId);
    },
    [refreshPods],
  );
}
