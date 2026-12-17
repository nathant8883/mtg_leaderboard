import { Stack } from 'expo-router';

import { PageStack } from '@/ui';

// A page of this tab opened from outside the app has home under it
export const unstable_settings = { anchor: 'index' };

/**
 * The Pod tab: home, and the pages that hang off it (pods, leaderboard, seasons, games, players,
 * invites). For a player with no pod, home gives its place to Everyone.
 */
export default function PodLayout() {
  return (
    <PageStack home="/">
      {/* Home draws its own top */}
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="everyone" options={{ headerShown: false }} />
      {/* This one was a tab and still writes its own title: the header is only its way back */}
      <Stack.Screen name="leaderboard" options={{ title: '' }} />
    </PageStack>
  );
}
