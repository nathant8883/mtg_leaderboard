/** What the admin screens read: my pods and every game in them, decks (retired too), players, members. */
import { matchesGetAllMatches, type MatchResponse, type PodMember, type PodSummary } from '@podpal/api-client';
import {
  decksGetAllDecksOptions,
  decksGetDeckMatchCountsOptions,
  playersGetAllPlayersOptions,
  podsGetPodMembersOptions,
  podsGetUserPodsOptions,
  seasonsListAllSeasonsOptions,
} from '@podpal/api-client/query';
import { mergeGames } from '@podpal/core';
import { useQueries, useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

const PAGE = 100;

/** The first key of the per-pod game lists. */
export const ADMIN_GAMES_KEY = 'adminGames';

/** Every game of one pod, newest first, a page at a time until a short page. */
async function loadPodGames(podId: string, signal: AbortSignal): Promise<MatchResponse[]> {
  const games: MatchResponse[] = [];
  for (let skip = 0; ; skip += PAGE) {
    const { data } = await matchesGetAllMatches({ query: { pod_id: podId, limit: PAGE, skip }, signal, throwOnError: true });
    games.push(...data);
    if (data.length < PAGE) break;
  }
  return games;
}

export function useMyPods() {
  return useQuery(podsGetUserPodsOptions());
}

/** Every game of each of my pods, as one list. */
export function useAdminGames() {
  const pods = useMyPods();
  const ids = useMemo(() => (pods.data ?? []).map((pod) => pod.id), [pods.data]);
  return useQueries({
    queries: ids.map((podId) => ({
      queryKey: [ADMIN_GAMES_KEY, podId],
      queryFn: ({ signal }: { signal: AbortSignal }) => loadPodGames(podId, signal),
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

export function useSeasonList() {
  return useQuery(seasonsListAllSeasonsOptions());
}

/** The members of each of these pods, by pod id. */
export function usePodMembers(pods: readonly PodSummary[]): Record<string, PodMember[]> {
  return useQueries({
    queries: pods.map((pod) => podsGetPodMembersOptions({ path: { pod_id: pod.id } })),
    combine: (results) => Object.fromEntries(pods.map((pod, index) => [pod.id, results[index]?.data ?? []])) as Record<string, PodMember[]>,
  });
}

/** How many seasons have games of these in them. */
export function seasonsPlayed(games: readonly { match_date: string }[], seasons: readonly { start: string; end: string }[]): number {
  return seasons.filter((season) =>
    games.some((game) => {
      const day = game.match_date.slice(0, 10);
      return day >= season.start.slice(0, 10) && day <= season.end.slice(0, 10);
    }),
  ).length;
}
