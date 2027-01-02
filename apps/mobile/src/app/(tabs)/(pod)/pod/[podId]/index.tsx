import { useLocalSearchParams } from 'expo-router';

import { PodScreen } from '@/features/manage/pods/PodScreen';

export default function PodRoute() {
  const { podId } = useLocalSearchParams<{ podId: string }>();
  return <PodScreen key={podId} podId={podId} />;
}
