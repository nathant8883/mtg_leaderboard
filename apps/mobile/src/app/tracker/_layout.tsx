import { Stack } from 'expo-router';

import { useTheme } from '@/theme';

/** Full-screen tracker stack, outside the tabs. No swipe-back: a stray edge swipe mid-game shouldn't leave. */
export default function TrackerLayout() {
  const { colors } = useTheme();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        gestureEnabled: false,
        animation: 'fade',
        // iOS 26 blurs a list's top edge under a header there isn't; a picker turned to face its seat got the blur across it
        scrollEdgeEffects: { top: 'hidden', bottom: 'hidden', left: 'hidden', right: 'hidden' },
        // The session draws its own background over this: the canvas, or the live game's own
        contentStyle: { backgroundColor: colors.bgCanvas },
      }}
    />
  );
}
