import { useLocalSearchParams } from 'expo-router';

import { PodEditScreen } from '@/features/admin/PodEditScreen';

export default function AdminPodRoute() {
  const { podId } = useLocalSearchParams<{ podId: string }>();
  return <PodEditScreen key={podId} podId={podId} />;
}
