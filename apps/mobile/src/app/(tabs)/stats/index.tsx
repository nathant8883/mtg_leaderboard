import { Stack } from 'expo-router';

import { DynamicsScreen } from '@/features/dynamics/DynamicsScreen';

export default function PodDynamicsRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Pod Dynamics' }} />
      <DynamicsScreen />
    </>
  );
}
