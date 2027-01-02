import { Stack } from 'expo-router';

import { PageStack } from '@/ui';

export const unstable_settings = { anchor: 'index' };

/** The game and deck editors, which draw their own bar, and the old addresses of All pods and the pod page. */
export default function AdminLayout() {
  return (
    <PageStack home="/all-pods">
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="game/[matchId]" options={{ headerShown: false, animation: 'slide_from_bottom' }} />
      <Stack.Screen name="deck/[deckId]" options={{ headerShown: false }} />
      <Stack.Screen name="pod/[podId]/index" options={{ headerShown: false }} />
      <Stack.Screen name="pod/[podId]/invite" options={{ headerShown: false }} />
    </PageStack>
  );
}
