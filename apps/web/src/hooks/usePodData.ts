/** What several screens read about the current pod, kept once in the app's saved data. */
import { useQuery } from '@tanstack/react-query';

import { deckApi, eventApi, playerApi } from '../services/api';
import { podKey } from '../services/queryCache';

/** The pod's players (`/players/`, which answers for the current pod, or a guest with none). */
export function usePodPlayers(podId: string | null | undefined) {
  return useQuery({ queryKey: podKey(podId, 'players'), queryFn: () => playerApi.getAll() });
}

/** The pod's decks (`/decks/`, which answers for the current pod, or a guest with none). */
export function usePodDecks(podId: string | null | undefined) {
  return useQuery({ queryKey: podKey(podId, 'decks'), queryFn: () => deckApi.getAll() });
}

/** The pod's tournaments and drafts; home shows them too. */
export function usePodEvents(podId: string | null | undefined) {
  return useQuery({ queryKey: podKey(podId, 'events'), queryFn: () => eventApi.getByPod(podId!), enabled: Boolean(podId) });
}
