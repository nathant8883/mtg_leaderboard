import { router, Stack } from 'expo-router';

import { apiErrorMessage } from '@/features/manage/apiError';
import { useCreateDeck } from '@/features/manage/decks/deckMutations';
import { DeckForm } from '@/features/manage/decks/DeckForm';

export default function NewDeckScreen() {
  const create = useCreateDeck();

  return (
    <>
      <Stack.Screen options={{ title: 'New Deck' }} />
      <DeckForm
        submitLabel="Create"
        saving={create.isPending}
        serverError={create.isError ? apiErrorMessage(create.error, "Couldn't create deck") : null}
        onSubmit={(body) => create.mutate({ body }, { onSuccess: () => router.back() })}
      />
    </>
  );
}
