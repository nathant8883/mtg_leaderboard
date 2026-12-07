import { Stack } from 'expo-router';

import { IconButton, PageStack } from '@/ui';

export const unstable_settings = { anchor: 'index' };

/** The Me tab: the profile, settings, edit profile, decks. */
export default function MeLayout() {
  return (
    <PageStack home="/me">
      {/* The profile writes its own name; the header holds the way into settings */}
      <Stack.Screen
        name="index"
        options={{ title: '', headerRight: () => <IconButton icon="sliders" label="Settings" variant="plain" href="/me/settings" /> }}
      />
      <Stack.Screen name="settings" options={{ title: 'Settings' }} />
    </PageStack>
  );
}
