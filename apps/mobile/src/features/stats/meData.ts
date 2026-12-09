/** What the me screens ask for and share: brackets, Elo lines, badges, an event's standings, the pod's name and tier. */
import type { EventPlacement, SeasonAwardWithPod } from '@podpal/api-client';
import {
  decklistsGetBracketOptions,
  eventsGetEventOptions,
  playersGetPlayerEventPlacementsOptions,
  podDynamicsGetEloHistoryOptions,
  podsGetUserPodsOptions,
  seasonsGetAwardsOptions,
} from '@podpal/api-client/query';
import { buildBadges, eloSeries, podHasPlus, type EventStandingLine, type ProfileBadge } from '@podpal/core';
import { useQueries, useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { useAuth } from '@/lib/auth/AuthProvider';

const LONG = 10 * 60_000;

/**
 * The bracket of each deck that has a list, by deck id: one request per deck, kept. A deck is
 * missing until its bracket is known.
 */
export function useBrackets(deckIds: readonly string[]): Record<string, number> {
  const results = useQueries({
    queries: deckIds.map((deckId) => ({ ...decklistsGetBracketOptions({ path: { deck_id: deckId } }), staleTime: LONG, retry: false })),
  });
  const known: Record<string, number> = {};
  results.forEach((result, index) => {
    const bracket = (result.data as { bracket?: unknown } | undefined)?.bracket;
    if (typeof bracket === 'number') known[deckIds[index]] = bracket;
  });
  return known;
}

/** The Elo line of each listed player for a season, by player id: one request per player, kept. */
export function useEloSeries(playerIds: readonly string[], season: string): Record<string, number[]> {
  const results = useQueries({
    queries: playerIds.map((playerId) => ({
      // As fresh as the standings beside it, so a saved game moves the line with the Elo
      ...podDynamicsGetEloHistoryOptions({ query: { player_id: playerId, season } }),
      retry: false,
    })),
  });
  const lines: Record<string, number[]> = {};
  results.forEach((result, index) => {
    if (result.data) lines[playerIds[index]] = eloSeries(result.data.history);
  });
  return lines;
}

/** A player's all-time Elo, for when no season is chosen. Null until known, or when they have no rated game. */
export function useAllTimeElo(playerId: string | undefined, enabled: boolean): number | null {
  const history = useQuery({
    ...podDynamicsGetEloHistoryOptions({ query: { player_id: playerId, season: 'all' } }),
    enabled: enabled && !!playerId,
  });
  return history.data && history.data.games_rated > 0 ? history.data.current_elo : null;
}

/** An event's final standings, for the badge of a placing in it. Nothing is asked for without an id. */
export function useEventStandings(eventId: string | null | undefined): EventStandingLine[] | null {
  const event = useQuery({
    ...eventsGetEventOptions({ path: { event_id: eventId ?? '' } }),
    enabled: !!eventId,
    staleTime: LONG,
  });
  return eventId ? ((event.data?.standings as EventStandingLine[] | undefined) ?? null) : null;
}

/** A player's badges: every pod's season awards, and their placings in this pod's events. */
export function useBadges(playerId: string | undefined) {
  const { player: me } = useAuth();
  const awards = useQuery({ ...seasonsGetAwardsOptions({ query: { player_id: playerId } }), enabled: !!playerId });
  const placements = useQuery({
    ...playersGetPlayerEventPlacementsOptions({ path: { player_id: playerId ?? '' }, query: { pod_id: me?.current_pod_id } }),
    enabled: !!playerId,
  });
  const badges: ProfileBadge[] = useMemo(
    () => buildBadges((awards.data ?? []) as SeasonAwardWithPod[], (placements.data ?? []) as EventPlacement[]),
    [awards.data, placements.data],
  );
  return { badges, queries: [awards, placements] as const };
}

/** The pod the signed-in player is in, from the pods they belong to. Null without one. */
export function useCurrentPod() {
  const { player } = useAuth();
  const podId = player?.current_pod_id ?? null;
  const pods = useQuery({ ...podsGetUserPodsOptions(), enabled: !!podId });
  const pod = podId ? ((pods.data ?? []).find((entry) => entry.id === podId) ?? null) : null;
  return { podId, pod };
}

/** Whether the current pod is on Pod Pal Plus: the gate for Plus features. */
export function usePlus(): boolean {
  return podHasPlus(useCurrentPod().pod);
}
