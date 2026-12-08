import { useLocalSearchParams } from 'expo-router';

import { DeckEditScreen } from '@/features/admin/DeckEditScreen';

/** Edit deck; "new" adds one. */
export default function AdminDeckRoute() {
  const { deckId } = useLocalSearchParams<{ deckId: string }>();
  return <DeckEditScreen key={deckId} deckId={deckId} />;
}
