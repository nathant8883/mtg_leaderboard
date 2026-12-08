/** Players and decks of the current pod (the API scopes both to it) */
import {
  decksCreateQuickDeck,
  playersCreateGuestPlayer,
  scryfallSearchCommanders,
  type CommanderCard,
  type DeckResponse,
  type PodPlayerResponse,
} from '@podpal/api-client';
import { decksGetAllDecksOptions, decksGetAllDecksQueryKey, playersGetAllPlayersOptions } from '@podpal/api-client/query';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';

import { unwrap } from '@/features/tracker/queue/queueHttp';

export type Player = PodPlayerResponse;
export type Deck = DeckResponse;

export function usePodData(enabled: boolean) {
  const players = useQuery({ ...playersGetAllPlayersOptions(), enabled });
  const decks = useQuery({ ...decksGetAllDecksOptions(), enabled });
  const queryClient = useQueryClient();

  const enabledDecks = useMemo(() => (decks.data ?? []).filter((d) => !d.disabled), [decks.data]);

  const addDeck = useCallback(
    (deck: Deck) => {
      queryClient.setQueryData(decksGetAllDecksQueryKey(), (prev: Deck[] | undefined) => [...(prev ?? []), deck]);
    },
    [queryClient],
  );

  return {
    players: players.data ?? [],
    decks: enabledDecks,
    loading: players.isPending || decks.isPending,
    // What was loaded before still seats a table when a refresh fails
    failed: (players.isError && !players.data) || (decks.isError && !decks.data),
    refetch: () => {
      void players.refetch();
      void decks.refetch();
    },
    addDeck,
  };
}

/** Read an error message from an API failure for display */
export function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

export async function createGuest(name: string) {
  return unwrap(playersCreateGuestPlayer({ query: { name } }));
}

export async function createQuickDeck(targetPlayerId: string, name: string, commander: string): Promise<Deck> {
  return unwrap(decksCreateQuickDeck({ body: { target_player_id: targetPlayerId, name, commander } }));
}

export async function searchCommanders(q: string): Promise<CommanderCard[]> {
  const result = await unwrap(scryfallSearchCommanders({ query: { q } }));
  return result.results;
}
