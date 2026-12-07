import { useCallback, useEffect, useRef, useState } from 'react';

import { usePod } from '../../contexts/PodContext';

/**
 * Makes a pod the current one, including a pod joined or created a moment ago.
 *
 * The pod context's `switchPod` only takes a pod that was in its list when the calling
 * component last rendered, so a pod that has just been joined is switched to one render
 * later, once the refreshed list holds it. The promise settles when the pod is the current
 * one, or when switching failed; the component has to stay mounted until then.
 */
export function useEnterPod(): (podId: string) => Promise<void> {
  const { userPods, currentPod, switchPod, refreshPods } = usePod();
  const [wanted, setWanted] = useState<string | null>(null);
  const started = useRef<string | null>(null);
  // Everyone waiting on the switch under way: two callers may ask for the same pod at once
  const waiting = useRef<{ resolve: () => void; reject: (error: unknown) => void }[]>([]);

  useEffect(() => {
    if (!wanted) return;
    if (currentPod?.id === wanted) {
      started.current = null;
      setWanted(null);
      waiting.current.splice(0).forEach((waiter) => waiter.resolve());
      return;
    }
    if (started.current === wanted || !userPods.some((pod) => pod.id === wanted)) return;
    started.current = wanted;
    switchPod(wanted).catch((error) => {
      started.current = null;
      setWanted(null);
      waiting.current.splice(0).forEach((waiter) => waiter.reject(error));
    });
  }, [wanted, userPods, currentPod?.id, switchPod]);

  return useCallback(
    async (podId: string) => {
      await refreshPods();
      await new Promise<void>((resolve, reject) => {
        waiting.current.push({ resolve, reject });
        setWanted(podId);
      });
    },
    [refreshPods],
  );
}
