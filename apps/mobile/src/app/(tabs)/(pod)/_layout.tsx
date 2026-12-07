import { Stack } from 'expo-router';

import { PageStack } from '@/ui';

// A page of this tab opened from outside the app has home under it
export const unstable_settings = { anchor: 'index' };

/** The Pod tab: home, and the pages that hang off it (pods, leaderboard, seasons, games, players, invites). */
export default function PodLayout() {
  return (
    <PageStack home="/">
      {/* Home draws its own top */}
      <Stack.Screen name="index" options={{ headerShown: false }} />
      {/* These two were tabs and still write their own title: the header is only their way back */}
      <Stack.Screen name="pods" options={{ title: '' }} />
      <Stack.Screen name="leaderboard" options={{ title: '' }} />
    </PageStack>
  );
}
