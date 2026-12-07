import { Stack } from 'expo-router';

import { DeckScreen } from '@/features/dynamics/deck/DeckScreen';

/** The deck page: above the tabs, under its own art. */
export default function DeckRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Deck', headerShown: false }} />
      <DeckScreen />
    </>
  );
}
