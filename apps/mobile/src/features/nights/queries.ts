/** Game-night and pod Discord queries and mutations on the generated client */
import { gameNightsGetNight, type DiscordPodStatus, type GameNightDetail } from '@podpal/api-client';
import {
  discordDisconnectMutation,
  discordGetPodDiscordOptions,
  discordGetPodDiscordQueryKey,
  discordListChannelsOptions,
  discordSetChannelMutation,
  gameNightsCancelNightMutation,
  gameNightsCreateNightMutation,
  gameNightsEndNightMutation,
  gameNightsGetNightOptions,
  gameNightsGetNightQueryKey,
  gameNightsListNightsOptions,
  gameNightsRsvpMutation,
  gameNightsUpdateNightMutation,
} from '@podpal/api-client/query';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { invalidateEndpoints } from '@/features/manage/queries';

/** The server answered that there is no such night (or that the address is not a night's). */
export class NightMissingError extends Error {}

export function useNight(nightId: string) {
  return useQuery({
    ...gameNightsGetNightOptions({ path: { night_id: nightId } }),
    queryFn: async ({ signal }) => {
      const { data, error, response } = await gameNightsGetNight({ path: { night_id: nightId }, signal });
      if (data) return data;
      if (response && (response.status === 404 || response.status === 422 || response.status === 403)) throw new NightMissingError();
      throw error ?? new Error('Night did not load');
    },
    retry: (failures, error) => !(error instanceof NightMissingError) && failures < 2,
  });
}

export function usePodNights(podId: string | null | undefined) {
  return useQuery({
    ...gameNightsListNightsOptions({ path: { pod_id: podId ?? '' } }),
    enabled: !!podId,
  });
}

/** Put a fresh night from a mutation into the cache and refresh the lists */
function useStoreNight() {
  const queryClient = useQueryClient();
  return (night: GameNightDetail) => {
    queryClient.setQueryData(gameNightsGetNightQueryKey({ path: { night_id: night.id } }), night);
    return invalidateEndpoints(queryClient, ['gameNightsListNights']);
  };
}

export function useNightMutations() {
  const store = useStoreNight();
  return {
    create: useMutation({ ...gameNightsCreateNightMutation(), onSuccess: store }),
    update: useMutation({ ...gameNightsUpdateNightMutation(), onSuccess: store }),
    rsvp: useMutation({ ...gameNightsRsvpMutation(), onSuccess: store }),
    cancel: useMutation({ ...gameNightsCancelNightMutation(), onSuccess: store }),
    end: useMutation({ ...gameNightsEndNightMutation(), onSuccess: store }),
  };
}

export function usePodDiscord(podId: string, enabled = true) {
  return useQuery({ ...discordGetPodDiscordOptions({ path: { pod_id: podId } }), enabled });
}

export function useDiscordChannels(podId: string, enabled: boolean) {
  return useQuery({ ...discordListChannelsOptions({ path: { pod_id: podId } }), enabled, staleTime: 0 });
}

export function useDiscordMutations(podId: string) {
  const queryClient = useQueryClient();
  const store = (status: DiscordPodStatus) => {
    queryClient.setQueryData(discordGetPodDiscordQueryKey({ path: { pod_id: podId } }), status);
  };
  return {
    setChannel: useMutation({ ...discordSetChannelMutation(), onSuccess: store }),
    disconnect: useMutation({ ...discordDisconnectMutation(), onSuccess: store }),
  };
}
