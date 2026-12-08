import { Stack, useLocalSearchParams } from 'expo-router';

import { PowerRankingsScreen } from '@/features/power/PowerRankingsScreen';

/** The pod's power rankings; `?deck=` is the deck they were opened from. */
export default function PowerRoute() {
  const { deck } = useLocalSearchParams<{ deck?: string }>();
  return (
    <>
      <Stack.Screen options={{ title: 'Power', headerShown: false }} />
      <PowerRankingsScreen from={deck ?? null} />
    </>
  );
}
