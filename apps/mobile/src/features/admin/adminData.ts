/**
 * What the admin screens read: the pods I am an admin of (every pod for a superuser), a season of
 * their games, all-time counts, their members' decks (retired too), players and guests, members.
 */
import { matchesGetAllMatches, type MatchResponse } from '@podpal/api-client';
import {
  adminGetAdminDecksOptions,
  adminGetAdminPlayersOptions,
  adminGetAdminPodsOptions,
  adminGetAdminTotalsOptions,
  decksGetDeckMatchCountsOptions,
} from '@podpal/api-client/query';
import { mergeGames, reachesBefore } from '@podpal/core';
import { useQueries, useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { useSeason } from '@/features/stats/season';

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

/** The pods I am an admin of: every pod for a superuser. */
export function useMyPods(enabled = true) {
  return useQuery({ ...adminGetAdminPodsOptions(), enabled });
}

/** The games of each of my pods (or of `only` one) back to `start` (null: all of them), as one list; none until `enabled`. */
export function useAdminGames(start: string | null, enabled: boolean, only?: string) {
  const pods = useMyPods(!only);
  const ids = useMemo(() => (only ? [only] : (pods.data ?? []).map((pod) => pod.id)), [only, pods.data]);
  return useQueries({
    queries: ids.map((podId) => ({
      queryKey: [ADMIN_GAMES_KEY, podId, start],
      queryFn: ({ signal }: { signal: AbortSignal }) => loadPodGames(podId, start, signal),
      enabled,
    })),
    combine: (results) => ({
      games: mergeGames(results.map((result) => result.data ?? [])),
      pending: (!only && pods.isPending) || results.some((result) => result.isPending),
      failed: (!only && pods.isError) || results.some((result) => result.isError && !result.data),
      refetch: () => Promise.all([...(only ? [] : [pods.refetch()]), ...(enabled ? results.map((result) => result.refetch()) : [])]),
    }),
  });
}

/** The first and last day of the season chosen, null for All time; `known` once the seasons are in. */
export function useGamesRange() {
  const season = useSeason();
  const all = season.selected === 'all';
  return {
    start: all ? null : (season.selectedSeason?.start ?? null),
    end: all ? null : (season.selectedSeason?.end ?? null),
    known: !season.isLoading && (all || season.selectedSeason != null || season.seasons.length === 0),
  };
}

/** My pods' members' decks, the retired ones too, each saying whether I may change it. */
export function useAdminDecks(enabled = true) {
  return useQuery({ ...adminGetAdminDecksOptions(), enabled });
}

export function useDeckGameCounts(enabled = true) {
  return useQuery({ ...decksGetDeckMatchCountsOptions(), enabled });
}

/** My pods' members and the guests who played in them, each saying whether I may change them. */
export function useAdminPlayers(enabled = true) {
  return useQuery({ ...adminGetAdminPlayersOptions(), enabled });
}

/** All-time games of each deck and player, and games and seasons of each pod, over my pods. */
export function useAdminTotals(enabled = true) {
  return useQuery({ ...adminGetAdminTotalsOptions(), enabled });
}
