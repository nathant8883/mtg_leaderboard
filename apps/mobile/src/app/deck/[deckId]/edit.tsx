import type { CreateDeckRequest, DeckResponse } from '@podpal/api-client';
import { decksGetDeckOptions } from '@podpal/api-client/query';
import { useQuery } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { ErrorState } from '@/components/display/Section';
import { Button, Loading } from '@/components/ui';
import { apiErrorMessage } from '@/features/manage/apiError';
import { confirmDestructive } from '@/features/manage/confirm';
import { needsArtReapply } from '@/features/manage/decks/deckLogic';
import { useDeleteDeck, useUpdateDeck } from '@/features/manage/decks/deckMutations';
import { DeckForm } from '@/features/manage/decks/DeckForm';

export default function EditDeckScreen() {
  const { deckId } = useLocalSearchParams<{ deckId: string }>();
  const deck = useQuery({ ...decksGetDeckOptions({ path: { deck_id: deckId } }), staleTime: 0 });
  const update = useUpdateDeck();
  const remove = useDeleteDeck();
  const [error, setError] = useState<string | null>(null);

  const save = async (previous: DeckResponse, body: CreateDeckRequest) => {
    setError(null);
    try {
      const saved = await update.mutateAsync({ path: { deck_id: deckId }, body });
      if (needsArtReapply(body, previous, saved)) {
        await update.mutateAsync({ path: { deck_id: deckId }, body: { ...body, colors: saved.colors } });
      }
      router.back();
    } catch (e) {
      setError(apiErrorMessage(e, "Couldn't save deck"));
    }
  };

  const confirmDelete = (target: DeckResponse) =>
    confirmDestructive(`Delete ${target.name}?`, 'Delete', () => {
      setError(null);
      remove.mutate(
        { path: { deck_id: deckId } },
        {
          onSuccess: () => router.back(),
          onError: (e) => setError(apiErrorMessage(e, "Couldn't delete deck")),
        },
      );
    });

  return (
    <>
      <Stack.Screen options={{ title: deck.data?.name ?? '' }} />
      {deck.isPending ? (
        <Loading />
      ) : deck.isError ? (
        <ErrorState onRetry={() => void deck.refetch()} />
      ) : (
        <DeckForm
          initial={deck.data}
          submitLabel="Save"
          saving={update.isPending}
          serverError={error}
          onSubmit={(body) => void save(deck.data, body)}
          footer={
            <Button
              label="Delete Deck"
              variant="danger"
              loading={remove.isPending}
              disabled={update.isPending}
              onPress={() => confirmDelete(deck.data)}
            />
          }
        />
      )}
    </>
  );
}
