import { Stack } from 'expo-router';

import { DynamicsScreen } from '@/features/dynamics/DynamicsScreen';

export default function StatsRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Stats', headerShown: false }} />
      <DynamicsScreen />
    </>
  );
}
