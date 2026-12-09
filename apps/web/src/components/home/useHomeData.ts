import type { HomeSeat } from '@podpal/core';
import { useQueries } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';

import type { DashboardStats, DeckLeaderboardEntry, Match, MatchPlayer, PlayerLeaderboardEntry, SeasonParam, TournamentEvent } from '../../services/api';
import { eventApi, leaderboardApi, matchApi } from '../../services/api';
import offlineQueue from '../../services/offlineQueue';
import { podKey } from '../../services/queryCache';

/** A seat as `/matches/recent` answers it: the match's seat plus the art and the Elo change. */
export type HomeGameSeat = MatchPlayer & Pick<HomeSeat, 'commander_image_url' | 'elo_change'>;

/** A game as `/matches/recent` answers it. */
export type HomeGame = Omit<Match, 'players'> & { players: HomeGameSeat[] };

/** Everything home draws from the server. A part that failed to load keeps its last answer. */
export interface HomeData {
  stats: DashboardStats | null;
  players: PlayerLeaderboardEntry[];
  decks: DeckLeaderboardEntry[];
  /** Newest first: the last game, then the three for the rows. */
  games: HomeGame[];
  events: TournamentEvent[];
}

/** `loading` before the first answer, `failed` when nothing could be loaded at all. */
export type HomeStatus = 'loading' | 'ready' | 'failed';

/** The last game and the three rows under it. */
const GAMES = 4;

const EMPTY: HomeData = { stats: null, players: [], decks: [], games: [], events: [] };

/** The keys of what home shows; the pod's events are the Events tab's too. */
export const homeKeys = {
  stats: (podId: string | null, season: SeasonParam) => podKey(podId, 'stats', season),
  players: (podId: string | null, season: SeasonParam) => podKey(podId, 'standings', season),
  decks: (podId: string | null, season: SeasonParam) => podKey(podId, 'deck-standings', season),
  games: (podId: string | null) => podKey(podId, 'recent-games', GAMES),
  events: (podId: string | null) => podKey(podId, 'events'),
};

/**
 * Home's data for a pod and a season scope, from the saved data at once and the server behind
 * it. Asked for again when either changes, and when anything is saved (services/queryCache).
 */
export function useHomeData(playerId: string | null, podId: string | null, season: SeasonParam) {
  const enabled = Boolean(playerId && podId);
  const results = useQueries({
    queries: [
      { queryKey: homeKeys.stats(podId, season), queryFn: () => leaderboardApi.getStats(season), enabled },
      { queryKey: homeKeys.players(podId, season), queryFn: () => leaderboardApi.getPlayerLeaderboard(season), enabled },
      { queryKey: homeKeys.decks(podId, season), queryFn: () => leaderboardApi.getDeckLeaderboard(season), enabled },
      { queryKey: homeKeys.games(podId), queryFn: () => matchApi.getRecent(GAMES) as Promise<HomeGame[]>, enabled },
      { queryKey: homeKeys.events(podId), queryFn: () => eventApi.getByPod(podId!), enabled },
    ],
  });
  const [stats, players, decks, games, events] = results;

  const data = useMemo<HomeData>(
    () =>
      enabled
        ? {
            stats: stats.data ?? null,
            players: players.data ?? [],
            decks: decks.data ?? [],
            games: games.data ?? [],
            events: events.data ?? [],
          }
        : EMPTY,
    [enabled, stats.data, players.data, decks.data, games.data, events.data],
  );

  let status: HomeStatus = 'ready';
  if (enabled && results.every((result) => result.data === undefined)) {
    if (results.every((result) => result.isError && !result.isFetching)) status = 'failed';
    else if (results.some((result) => result.isPending || result.isFetching)) status = 'loading';
  }

  const reload = () => {
    results.forEach((result) => void result.refetch());
  };

  return { data, status, reload };
}

/** A game saved on this device and not on the server yet. */
export interface UnsyncedGame {
  id: string;
  winner: string;
  deck: string;
  deckId: string;
  players: number;
  date: string;
}

/**
 * The games waiting to sync, newest first. `count` is the shell's count of them, which it
 * polls: the list is read again whenever it changes, and when a game is saved.
 */
export function useUnsyncedGames(count: number): UnsyncedGame[] {
  const [games, setGames] = useState<UnsyncedGame[]>([]);

  useEffect(() => {
    let stale = false;
    const read = async () => {
      try {
        const queued = await offlineQueue.getAllMatches();
        if (stale) return;
        setGames(
          [...queued]
            .sort((a, b) => b.metadata.queuedAt - a.metadata.queuedAt)
            .map((game) => {
              const { winner_player_id, winner_deck_id, player_deck_pairs, match_date } = game.matchData;
              return {
                id: game.id,
                winner: game.metadata.playerSnapshots.find((player) => player.id === winner_player_id)?.name ?? '',
                deck: game.metadata.deckSnapshots.find((deck) => deck.id === winner_deck_id)?.name ?? '',
                deckId: winner_deck_id,
                players: player_deck_pairs.length,
                date: match_date,
              };
            }),
        );
      } catch (err) {
        console.error('Error loading unsynced games:', err);
      }
    };
    read();
    window.addEventListener('refreshMatches', read);
    return () => {
      stale = true;
      window.removeEventListener('refreshMatches', read);
    };
  }, [count]);

  return games;
}
