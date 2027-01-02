import {
  podsAcceptInviteMutation,
  podsCreatePodMutation,
  podsDeclineInviteMutation,
  podsDemoteFromAdminMutation,
  podsInviteToPodMutation,
  podsPromoteToAdminMutation,
  podsUpdatePodMutation,
} from '@podpal/api-client/query';
import { useMutation, useQueryClient } from '@tanstack/react-query';

import { useAfterPodChange } from '@/features/manage/podSwitch';
import { invalidateEndpoints, POD_ENDPOINTS } from '@/features/manage/queries';
import { useAuth } from '@/lib/auth/AuthProvider';

/** Membership of the current pod also feeds its players, decks and stats */
const CURRENT_POD_ENDPOINTS = [...POD_ENDPOINTS, 'playersGetAllPlayers', 'decksGetAllDecks'];

function useInvalidatePods() {
  const queryClient = useQueryClient();
  const { player } = useAuth();
  return (podId?: string) =>
    invalidateEndpoints(queryClient, podId && podId === player?.current_pod_id ? CURRENT_POD_ENDPOINTS : POD_ENDPOINTS);
}

/** The API makes a new pod the current one */
export function useCreatePod() {
  const afterPodChange = useAfterPodChange();
  return useMutation({ ...podsCreatePodMutation(), onSuccess: afterPodChange });
}

export function useUpdatePod() {
  const invalidate = useInvalidatePods();
  return useMutation({ ...podsUpdatePodMutation(), onSuccess: (_d, vars) => invalidate(vars.path.pod_id) });
}

export function useMemberMutations() {
  const invalidate = useInvalidatePods();
  const onSuccess = (_d: unknown, vars: { path: { pod_id: string } }) => invalidate(vars.path.pod_id);
  return {
    promote: useMutation({ ...podsPromoteToAdminMutation(), onSuccess }),
    demote: useMutation({ ...podsDemoteFromAdminMutation(), onSuccess }),
  };
}

export function useInvite() {
  return useMutation(podsInviteToPodMutation());
}

export function useInviteResponses() {
  const invalidate = useInvalidatePods();
  return {
    accept: useMutation({ ...podsAcceptInviteMutation(), onSuccess: () => invalidate() }),
    decline: useMutation({ ...podsDeclineInviteMutation(), onSuccess: () => invalidate() }),
  };
}
