/** What the admin screens read: my pods and a season of their games, all-time counts, decks (retired too), players, members. */
import { matchesGetAllMatches, type MatchResponse, type PodMember, type PodSummary } from '@podpal/api-client';
import {
  decksGetAllDecksOptions,
  decksGetDeckMatchCountsOptions,
  matchesGetAdminTotalsOptions,
  playersGetAllPlayersOptions,
  podsGetPodMembersOptions,
  podsGetUserPodsOptions,
} from '@podpal/api-client/query';
import { mergeGames, reachesBefore } from '@podpal/core';
import { useQueries, useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

const PAGE = 100;

/** The first key of the per-pod game lists. */
export const ADMIN_GAMES_KEY = 'adminGames';

/** One pod's games, newest first, back to `start` (a `YYYY-MM-DD` day) or all of them, a page at a time. */
async function loadPodGames(podId: string, start: string | null, signal: AbortSignal): Promise<MatchResponse[]> {
  const games: MatchResponse[] = [];
  for (let skip = 0; ; skip += PAGE) {
    const { data } = await matchesGetAllMatches({ query: { pod_id: podId, limit: PAGE, skip }, signal, throwOnError: true });
    games.push(...data);
    if (data.length < PAGE || reachesBefore(data, start)) break;
  }
  return games;
}

export function useMyPods() {
  return useQuery(podsGetUserPodsOptions());
}

/** The games of each of my pods back to `start` (null: all of them), as one list; none until `enabled`. */
export function useAdminGames(start: string | null, enabled: boolean) {
  const pods = useMyPods();
  const ids = useMemo(() => (pods.data ?? []).map((pod) => pod.id), [pods.data]);
  return useQueries({
    queries: ids.map((podId) => ({
      queryKey: [ADMIN_GAMES_KEY, podId, start],
      queryFn: ({ signal }: { signal: AbortSignal }) => loadPodGames(podId, start, signal),
      enabled,
    })),
    combine: (results) => ({
      games: mergeGames(results.map((result) => result.data ?? [])),
      byPod: Object.fromEntries(ids.map((id, index) => [id, results[index]?.data ?? []])) as Record<string, MatchResponse[]>,
      pending: pods.isPending || results.some((result) => result.isPending),
      failed: pods.isError || results.some((result) => result.isError && !result.data),
      refetch: () => Promise.all([pods.refetch(), ...results.map((result) => result.refetch())]),
    }),
  });
}

export function useAdminDecks() {
  return useQuery(decksGetAllDecksOptions({ query: { include_retired: true } }));
}

export function useDeckGameCounts() {
  return useQuery(decksGetDeckMatchCountsOptions());
}

export function useAdminPlayers() {
  return useQuery(playersGetAllPlayersOptions());
}

/** All-time games of each deck and player, and games and seasons of each pod, over my pods. */
export function useAdminTotals() {
  return useQuery(matchesGetAdminTotalsOptions());
}

/** The members of each of these pods, by pod id. */
export function usePodMembers(pods: readonly PodSummary[]): Record<string, PodMember[]> {
  return useQueries({
    queries: pods.map((pod) => podsGetPodMembersOptions({ path: { pod_id: pod.id } })),
    combine: (results) => Object.fromEntries(pods.map((pod, index) => [pod.id, results[index]?.data ?? []])) as Record<string, PodMember[]>,
  });
}
