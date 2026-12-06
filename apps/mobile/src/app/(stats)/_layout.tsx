import { legacyColors as colors } from '@podpal/tokens';
import { Stack } from 'expo-router';

/** Detail screens pushed from Home and Leaderboard (player, matches, seasons) */
export default function StatsLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.text,
        headerTitleAlign: 'center',
        headerShadowVisible: false,
        headerBackButtonDisplayMode: 'minimal',
        contentStyle: { backgroundColor: colors.background },
      }}
    />
  );
}
