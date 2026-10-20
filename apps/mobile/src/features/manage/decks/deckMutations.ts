import {
  decksAcceptQuickDeckMutation,
  decksCreateDeckMutation,
  decksDeleteDeckMutation,
  decksUpdateDeckMutation,
} from '@podpal/api-client/query';
import { useMutation, useQueryClient } from '@tanstack/react-query';

import { DECK_ENDPOINTS, invalidateEndpoints } from '@/features/manage/queries';

function useInvalidateDecks() {
  const queryClient = useQueryClient();
  return () => invalidateEndpoints(queryClient, DECK_ENDPOINTS);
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
  const invalidate = useInvalidateDecks();
  return useMutation({ ...decksDeleteDeckMutation(), onSuccess: invalidate });
}

export function useAcceptDeck() {
  const invalidate = useInvalidateDecks();
  return useMutation({ ...decksAcceptQuickDeckMutation(), onSuccess: invalidate });
}
