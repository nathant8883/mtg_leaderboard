import { legacyColors as colors } from '@podpal/tokens';
import { Stack } from 'expo-router';

/** Pod Dynamics analytics, pushed from Home */
export default function DynamicsLayout() {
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
