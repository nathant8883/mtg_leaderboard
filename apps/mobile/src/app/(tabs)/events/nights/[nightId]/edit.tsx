import { useLocalSearchParams } from 'expo-router';

import { NightEdit } from '@/features/nights/NightEdit';

export default function EditNightRoute() {
  const { nightId } = useLocalSearchParams<{ nightId: string }>();
  return <NightEdit key={nightId} nightId={nightId} />;
}
