import type { HomeSeat } from '@podpal/core';
import { useCallback, useEffect, useRef, useState } from 'react';

import type { DashboardStats, DeckLeaderboardEntry, Match, MatchPlayer, PlayerLeaderboardEntry, SeasonParam, TournamentEvent } from '../../services/api';
import { eventApi, leaderboardApi, matchApi } from '../../services/api';
import offlineQueue from '../../services/offlineQueue';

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

/*
 * What home last showed for a pod and season, kept for as long as the app is open: coming back
 * to home draws at once and then refreshes, and a pod already seen still shows offline.
 */
const seen = new Map<string, HomeData>();

const settled = <T,>(result: PromiseSettledResult<T>): T | undefined => (result.status === 'fulfilled' ? result.value : undefined);

/**
 * Home's data for a pod and a season scope. Reloads when a game is saved or synced
 * (`refreshMatches`) and when the pod changes (`podSwitched`).
 */
export function useHomeData(playerId: string | null, podId: string | null, season: SeasonParam) {
  const key = playerId && podId ? `${playerId}|${podId}|${season}` : null;
  const [state, setState] = useState<{ key: string | null; data: HomeData; status: HomeStatus }>(() => ({
    key,
    data: (key && seen.get(key)) || EMPTY,
    status: !key || seen.has(key) ? 'ready' : 'loading',
  }));
  const latest = useRef(0);

  const load = useCallback(async () => {
    const request = ++latest.current;
    if (!key || !podId) {
      setState({ key, data: EMPTY, status: 'ready' });
      return;
    }
    const before = seen.get(key);
    setState({ key, data: before ?? EMPTY, status: before ? 'ready' : 'loading' });

    const [stats, players, decks, games, events] = await Promise.allSettled([
      leaderboardApi.getStats(season),
      leaderboardApi.getPlayerLeaderboard(season),
      leaderboardApi.getDeckLeaderboard(season),
      matchApi.getRecent(GAMES) as Promise<HomeGame[]>,
      eventApi.getByPod(podId),
    ]);
    if (request !== latest.current) return;

    const results = [stats, players, decks, games, events];
    if (results.every((result) => result.status === 'rejected')) {
      results.forEach((result) => console.error('Error loading home:', (result as PromiseRejectedResult).reason));
      setState({ key, data: before ?? EMPTY, status: before ? 'ready' : 'failed' });
      return;
    }
    const data: HomeData = {
      stats: settled(stats) ?? before?.stats ?? null,
      players: settled(players) ?? before?.players ?? [],
      decks: settled(decks) ?? before?.decks ?? [],
      games: settled(games) ?? before?.games ?? [],
      events: settled(events) ?? before?.events ?? [],
    };
    seen.set(key, data);
    setState({ key, data, status: 'ready' });
  }, [key, podId, season]);

  useEffect(() => {
    load();
    window.addEventListener('refreshMatches', load);
    window.addEventListener('podSwitched', load);
    return () => {
      window.removeEventListener('refreshMatches', load);
      window.removeEventListener('podSwitched', load);
    };
  }, [load]);

  // Between a change of pod or season and the effect that loads it, show what that one last had
  if (state.key !== key) {
    const before = key ? seen.get(key) : undefined;
    return { data: before ?? EMPTY, status: (!key || before ? 'ready' : 'loading') as HomeStatus, reload: load };
  }
  return { data: state.data, status: state.status, reload: load };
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
