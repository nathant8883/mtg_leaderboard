import type { DashboardStatsResponse, DeckLeaderboardEntry, EventResponse, MatchResponse, PlayerLeaderboardEntry } from '@podpal/api-client';
import {
  leaderboardGetDashboardStatsOptions,
  leaderboardGetDeckLeaderboardOptions,
  leaderboardGetPlayerLeaderboardOptions,
  matchesGetRecentMatchesOptions,
} from '@podpal/api-client/query';
import { useQuery } from '@tanstack/react-query';

import { usePodEvents } from '@/features/events/queries';
import { useSeason } from '@/features/stats/season';
import { usePullToRefresh } from '@/features/stats/usePullToRefresh';

/** Everything home draws from the server. A part that failed to load keeps its last answer. */
export interface HomeData {
  stats: DashboardStatsResponse | null;
  players: PlayerLeaderboardEntry[];
  decks: DeckLeaderboardEntry[];
  /** Newest first: the last game, then the three for the rows. */
  games: MatchResponse[];
  events: EventResponse[];
}

/** `loading` before the first answer, `failed` when nothing could be loaded at all. */
export type HomeStatus = 'loading' | 'ready' | 'failed';

/** The last game and the three rows under it. */
const GAMES = 4;

/**
 * Home's data for the current pod and the chosen season: the stats, both leaderboards, the
 * latest games and the pod's events, asked for together. The answers are kept on the device,
 * so home still draws with no connection.
 */
export function useHomeData(podId: string | null | undefined) {
  const { seasonParam } = useSeason();
  const season = { query: { season: seasonParam } };
  const stats = useQuery(leaderboardGetDashboardStatsOptions(season));
  const players = useQuery(leaderboardGetPlayerLeaderboardOptions(season));
  const decks = useQuery(leaderboardGetDeckLeaderboardOptions(season));
  const games = useQuery(matchesGetRecentMatchesOptions({ query: { limit: GAMES } }));
  const events = usePodEvents(podId);

  const parts = [stats, players, decks, games, events];
  const { refreshing, onRefresh } = usePullToRefresh(parts);

  // A request held back for want of a connection is not on its way
  const status: HomeStatus = parts.some((part) => part.isPending && part.fetchStatus !== 'paused')
    ? 'loading'
    : parts.every((part) => part.data === undefined)
      ? 'failed'
      : 'ready';

  const data: HomeData = {
    stats: stats.data ?? null,
    players: players.data ?? [],
    decks: decks.data ?? [],
    games: games.data ?? [],
    events: events.data ?? [],
  };

  return { data, status, refreshing, onRefresh };
}
