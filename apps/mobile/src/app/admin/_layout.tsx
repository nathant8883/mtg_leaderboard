import { Stack } from 'expo-router';

import { PageStack } from '@/ui';

export const unstable_settings = { anchor: 'index' };

/** Admin, for superusers: the four lists, and the editors that open from them. Each draws its own bar. */
export default function AdminLayout() {
  return (
    <PageStack home="/me/settings">
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="game/[matchId]" options={{ headerShown: false, animation: 'slide_from_bottom' }} />
      <Stack.Screen name="deck/[deckId]" options={{ headerShown: false }} />
      <Stack.Screen name="pod/[podId]/index" options={{ headerShown: false }} />
      <Stack.Screen name="pod/[podId]/invite" options={{ title: 'Invite' }} />
    </PageStack>
  );
}
