/** Query helpers for the management screens */
import type { QueryClient } from '@tanstack/react-query';
import { decksGetPendingDecksOptions, podsGetPendingInvitesOptions } from '@podpal/api-client/query';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

/**
 * Invalidate every cached query from the given generated endpoints, whatever
 * their params (generated keys are `[{ _id, ...params }]`).
 */
export function invalidateEndpoints(queryClient: QueryClient, ids: readonly string[]): Promise<void> {
  return queryClient.invalidateQueries({
    predicate: (query) => {
      const head = query.queryKey[0] as { _id?: unknown } | undefined;
      return typeof head?._id === 'string' && ids.includes(head._id);
    },
  });
}

/** Everything that lists or counts decks */
export const DECK_ENDPOINTS = [
  'decksGetAllDecks',
  'decksGetDeck',
  'decksGetPendingDecks',
  'decksGetDeckMatchCounts',
  'playersGetPlayerDetail',
  'leaderboardGetDeckLeaderboard',
] as const;

/** Everything about pods and their membership, and Admin's list of them */
export const POD_ENDPOINTS = ['podsGetUserPods', 'podsGetPod', 'podsGetPodMembers', 'podsGetPendingInvites', 'adminGetAdminPods'] as const;

/** Pending quick decks and pod invites, for tab badges and banners */
export function usePendingCounts() {
  const decks = useQuery(decksGetPendingDecksOptions());
  const invites = useQuery(podsGetPendingInvitesOptions());
  return { pendingDecks: decks.data?.length ?? 0, pendingInvites: invites.data?.length ?? 0 };
}

export function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}
