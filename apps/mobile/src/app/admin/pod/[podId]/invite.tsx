import { useLocalSearchParams } from 'expo-router';

import { InviteScreen } from '@/features/manage/pods/InviteScreen';

export default function AdminInviteRoute() {
  const { podId } = useLocalSearchParams<{ podId: string }>();
  return <InviteScreen podId={podId} />;
}
