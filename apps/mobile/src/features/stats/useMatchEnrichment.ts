import type { EloHistoryPoint, MatchResponse } from '@podpal/api-client';
import { decksGetAllDecksOptions, podDynamicsGetEloHistoryOptions } from '@podpal/api-client/query';
import { useQueries, useQuery } from '@tanstack/react-query';

export interface MatchExtras {
  /** Commander art by deck id */
  commanderImage: (deckId: string) => string | null;
  /** Elo change and rating after the match for one player, when known */
  elo: (matchId: string, playerId: string) => EloHistoryPoint | undefined;
}

/**
 * MatchResponse carries no commander art or Elo, so (like web) join the pod's
 * deck list and each player's all-time Elo history onto the matches.
 */
export function useMatchEnrichment(matches: MatchResponse[]): MatchExtras {
  const decks = useQuery(decksGetAllDecksOptions());

  const playerIds = [...new Set(matches.flatMap((m) => m.players.map((p) => p.player_id)))].sort();
  const histories = useQueries({
    queries: playerIds.map((playerId) => ({
      ...podDynamicsGetEloHistoryOptions({ query: { player_id: playerId, season: 'all' } }),
      staleTime: 60_000,
    })),
  });

  const images = new Map((decks.data ?? []).map((d) => [d.id, d.commander_image_url]));
  const eloByKey = new Map<string, EloHistoryPoint>();
  histories.forEach((history, index) => {
    history.data?.history.forEach((point) => eloByKey.set(`${point.match_id}:${playerIds[index]}`, point));
  });

  return {
    commanderImage: (deckId) => images.get(deckId) ?? null,
    elo: (matchId, playerId) => eloByKey.get(`${matchId}:${playerId}`),
  };
}
