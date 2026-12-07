import { Stack } from 'expo-router';

import { PageStack } from '@/ui';

export const unstable_settings = { anchor: 'index' };

/** The Me tab: the profile, settings, edit profile, decks. */
export default function MeLayout() {
  return (
    <PageStack home="/me">
      {/* The profile draws its own top bar, with the way into settings */}
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="settings" options={{ title: 'Settings' }} />
    </PageStack>
  );
}
