import { useLocalSearchParams } from 'expo-router';

import { ManagePodScreen } from '@/features/manage/pods/ManagePodScreen';

export default function ManagePodRoute() {
  const { podId } = useLocalSearchParams<{ podId: string }>();
  return <ManagePodScreen podId={podId} />;
}
