import { podsGetUserPodsOptions } from '@podpal/api-client/query';
import { useQuery } from '@tanstack/react-query';

import { useHiddenByDelete } from '@/features/admin/pendingDeletes';

/** The pods I am in, less any I have just left or deleted. */
export function useUserPods() {
  const query = useQuery(podsGetUserPodsOptions());
  const hidden = useHiddenByDelete();
  return { query, pods: (query.data ?? []).filter((pod) => !hidden('pod', pod.id) && !hidden('myPod', pod.id)) };
}
