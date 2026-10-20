import type { MatchResponse } from '@podpal/api-client';
import { useMemo } from 'react';

export interface MatchExtras {
  /** Commander art by deck id */
  commanderImage: (deckId: string) => string | null;
  /** Elo change and rating after the match for one player, when the match was rated */
  elo: (matchId: string, playerId: string) => { change: number; elo: number } | undefined;
}

/** Index the per-seat commander art and Elo the API includes on each match */
export function useMatchEnrichment(matches: MatchResponse[]): MatchExtras {
  return useMemo(() => {
    const images = new Map<string, string | null>();
    const elo = new Map<string, { change: number; elo: number }>();
    for (const match of matches) {
      for (const seat of match.players) {
        if (!images.get(seat.deck_id)) images.set(seat.deck_id, seat.commander_image_url);
        if (seat.elo_change !== null && seat.elo_after !== null) {
          elo.set(`${match.id}:${seat.player_id}`, { change: seat.elo_change, elo: seat.elo_after });
        }
      }
    }
    return {
      commanderImage: (deckId) => images.get(deckId) ?? null,
      elo: (matchId, playerId) => elo.get(`${matchId}:${playerId}`),
    };
  }, [matches]);
}
