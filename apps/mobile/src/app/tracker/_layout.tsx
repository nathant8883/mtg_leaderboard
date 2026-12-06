import { legacyColors as colors } from '@podpal/tokens';
import { Stack } from 'expo-router';

/** Full-screen tracker stack, outside the tabs. No swipe-back: a stray edge swipe mid-game shouldn't leave. */
export default function TrackerLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        gestureEnabled: false,
        animation: 'fade',
        contentStyle: { backgroundColor: colors.background },
      }}
    />
  );
}
