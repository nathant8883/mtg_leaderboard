import { authSwitchPod, podsJoinPod } from '@podpal/api-client';
import Storage from 'expo-sqlite/kv-store';
import { router } from 'expo-router';
import { useEffect, useSyncExternalStore } from 'react';

import { sendHeldDeletes } from '@/features/admin/pendingDeletes';
import { createHeldCode, joinRefusal } from '@/features/join/heldCode';
import { apiErrorMessage } from '@/features/manage/apiError';
import { useAfterPodChange } from '@/features/manage/podSwitch';
import { showToast } from '@/ui';

const held = createHeldCode(Storage);

/** Keeps a join link's code until somebody is signed in to use it. */
export const keepJoinCode = held.keep;

/** The code being used now: an effect can run twice. */
let joining: string | null = null;

/** Uses the code of a join link once signed in: joins the pod, makes it the current one and opens its page. */
export function useJoinLink(signedIn: boolean): void {
  const opened = useSyncExternalStore(held.subscribe, held.opened, held.opened);
  const afterPodChange = useAfterPodChange();

  useEffect(() => {
    const code = signedIn ? held.get() : null;
    if (!code) return;
    router.dismissTo('/');
    if (joining === code) return;
    joining = code;
    const join = async () => {
      // A Leave still waiting for its Undo would undo this
      await sendHeldDeletes();
      const { data, error, response } = await podsJoinPod({ body: { code } });
      // Not answered: it is used the next time the app opens
      if (response) held.clear(code);
      if (!data) {
        showToast(joinRefusal(response?.status, apiErrorMessage(error, "Couldn't join")));
        return;
      }
      await authSwitchPod({ query: { pod_id: data.pod_id }, throwOnError: true });
      await afterPodChange();
      router.push({ pathname: '/pod/[podId]', params: { podId: data.pod_id } });
      showToast(`Joined ${data.pod_name}`);
    };
    join()
      .catch((problem) => showToast(apiErrorMessage(problem, "Couldn't join")))
      .finally(() => {
        joining = null;
      });
  }, [signedIn, opened, afterPodChange]);
}
