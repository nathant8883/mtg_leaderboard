import { legacyColors as colors } from '@podpal/tokens';
import { Stack } from 'expo-router';

/** Management screens pushed from Me and Pods (decks, profile, pods, invites) */
export default function ManageLayout() {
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
