import { legacyColors as colors } from '@podpal/tokens';
import { Stack } from 'expo-router';

/** Events: list, create and dashboard as stack screens; the table's match full-screen like the tracker */
export default function EventsLayout() {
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
    >
      {/* No swipe-back mid-game, as in the tracker */}
      <Stack.Screen
        name="events/[eventId]/match/[podIndex]"
        options={{ headerShown: false, gestureEnabled: false, animation: 'fade' }}
      />
    </Stack>
  );
}
