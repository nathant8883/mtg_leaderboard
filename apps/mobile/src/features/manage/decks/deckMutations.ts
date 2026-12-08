import {
  decklistsDeleteDecklistMutation,
  decklistsPatchDecklistMutation,
  decklistsPutDecklistMutation,
  decklistsRefreshDecklistMutation,
  decksAcceptQuickDeckMutation,
  decksCreateDeckMutation,
  decksDeleteDeckMutation,
  decksUpdateDeckMutation,
} from '@podpal/api-client/query';
import { useMutation, useQueryClient } from '@tanstack/react-query';

import { DECK_ENDPOINTS, invalidateEndpoints } from '@/features/manage/queries';

/** Everything read from a deck's linked list, and the power read from it */
const LIST_ENDPOINTS = [
  'decklistsGetDecklist',
  'decklistsGetBracket',
  'decklistsGetStats',
  'decklistsListVersions',
  'decklistsGetVersion',
  'powerGetDeckPower',
  'powerGetPowerRankings',
] as const;

/** A deck's name or commander changed: what lists decks is read again, power and rankings with it. */
function useInvalidateDecks() {
  const queryClient = useQueryClient();
  return () => invalidateEndpoints(queryClient, [...DECK_ENDPOINTS, 'powerGetDeckPower', 'powerGetPowerRankings']);
}

/** A deck's list changed: the list, its bracket and its figures are read again, and so is what lists decks. */
function useInvalidateLists() {
  const queryClient = useQueryClient();
  return () => invalidateEndpoints(queryClient, [...LIST_ENDPOINTS, ...DECK_ENDPOINTS]);
}

export function useCreateDeck() {
  const invalidate = useInvalidateDecks();
  return useMutation({ ...decksCreateDeckMutation(), onSuccess: invalidate });
}

export function useUpdateDeck() {
  const invalidate = useInvalidateDecks();
  return useMutation({ ...decksUpdateDeckMutation(), onSuccess: invalidate });
}

export function useDeleteDeck() {
  const invalidate = useInvalidateLists();
  return useMutation({ ...decksDeleteDeckMutation(), onSuccess: invalidate });
}

export function useAcceptDeck() {
  const invalidate = useInvalidateDecks();
  return useMutation({ ...decksAcceptQuickDeckMutation(), onSuccess: invalidate });
}

/** Link a Moxfield, ManaBox or Archidekt list to a deck */
export function useLinkList() {
  const invalidate = useInvalidateLists();
  return useMutation({ ...decklistsPutDecklistMutation(), onSuccess: invalidate });
}

/** Show or hide a deck's list */
export function useListVisibility() {
  const invalidate = useInvalidateLists();
  return useMutation({ ...decklistsPatchDecklistMutation(), onSuccess: invalidate });
}

export function useRefreshList() {
  const invalidate = useInvalidateLists();
  return useMutation({ ...decklistsRefreshDecklistMutation(), onSuccess: invalidate });
}

export function useUnlinkList() {
  const invalidate = useInvalidateLists();
  return useMutation({ ...decklistsDeleteDecklistMutation(), onSuccess: invalidate });
}
