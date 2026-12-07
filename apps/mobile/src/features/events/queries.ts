/** Event queries and organizer mutations on the generated client */
import { eventsGetEvent, type EventResponse } from '@podpal/api-client';
import {
  eventsAdvanceRoundMutation,
  eventsCancelEventMutation,
  eventsCompleteTournamentMutation,
  eventsCreateEventMutation,
  eventsDeleteEventMutation,
  eventsGetEventOptions,
  eventsGetEventQueryKey,
  eventsListEventsForPodOptions,
  eventsRegisterDraftDeckMutation,
  eventsStartTournamentMutation,
} from '@podpal/api-client/query';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { hasMatchInProgress } from '@/features/events/eventLogic';
import { invalidateEndpoints } from '@/features/manage/queries';

/** Everything that shows events */
export const EVENT_ENDPOINTS = ['eventsGetEvent', 'eventsListEventsForPod', 'eventsGetBusyPlayers'] as const;

/** Live tables are polled, as web's dashboard does */
const LIVE_POLL_MS = 5000;

/** The server answered that there is no such event (or that the address is not an event's). */
export class EventMissingError extends Error {}

export function useEvent(eventId: string) {
  return useQuery({
    ...eventsGetEventOptions({ path: { event_id: eventId } }),
    queryFn: async ({ signal }) => {
      const { data, error, response } = await eventsGetEvent({ path: { event_id: eventId }, signal });
      if (data) return data;
      if (response && (response.status === 404 || response.status === 422)) throw new EventMissingError();
      throw error ?? new Error('Event did not load');
    },
    retry: (failures, error) => !(error instanceof EventMissingError) && failures < 2,
    refetchInterval: (query) => (query.state.data && hasMatchInProgress(query.state.data) ? LIVE_POLL_MS : false),
  });
}

export function usePodEvents(podId: string | null | undefined) {
  return useQuery({
    ...eventsListEventsForPodOptions({ path: { pod_id: podId ?? '' } }),
    enabled: !!podId,
  });
}

/** Put a fresh event from a mutation into the cache and refresh the lists */
function useStoreEvent() {
  const queryClient = useQueryClient();
  return (event: EventResponse) => {
    queryClient.setQueryData(eventsGetEventQueryKey({ path: { event_id: event.id } }), event);
    return invalidateEndpoints(queryClient, ['eventsListEventsForPod', 'eventsGetBusyPlayers']);
  };
}

export function useEventMutations() {
  const store = useStoreEvent();
  const queryClient = useQueryClient();
  return {
    create: useMutation({ ...eventsCreateEventMutation(), onSuccess: store }),
    start: useMutation({ ...eventsStartTournamentMutation(), onSuccess: store }),
    advance: useMutation({ ...eventsAdvanceRoundMutation(), onSuccess: store }),
    complete: useMutation({ ...eventsCompleteTournamentMutation(), onSuccess: store }),
    cancel: useMutation({ ...eventsCancelEventMutation(), onSuccess: store }),
    registerDraftDeck: useMutation({ ...eventsRegisterDraftDeckMutation(), onSuccess: store }),
    remove: useMutation({
      ...eventsDeleteEventMutation(),
      onSuccess: (_data, vars) => {
        queryClient.removeQueries({ queryKey: eventsGetEventQueryKey({ path: { event_id: vars.path.event_id } }) });
        return invalidateEndpoints(queryClient, ['eventsListEventsForPod', 'eventsGetBusyPlayers', 'matchesGetRecentMatches']);
      },
    }),
  };
}
