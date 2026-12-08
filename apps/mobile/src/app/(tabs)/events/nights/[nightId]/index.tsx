import { useLocalSearchParams } from 'expo-router';

import { NightScreen } from '@/features/nights/NightScreen';

export default function NightRoute() {
  const { nightId } = useLocalSearchParams<{ nightId: string }>();
  return <NightScreen key={nightId} nightId={nightId} />;
}
