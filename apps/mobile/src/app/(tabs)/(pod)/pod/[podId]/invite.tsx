import { Redirect, useLocalSearchParams } from 'expo-router';

/** Invite's old address. */
export default function InviteRoute() {
  const { podId, ...params } = useLocalSearchParams<{ podId: string }>();
  return <Redirect href={{ pathname: '/pod/[podId]', params: { ...params, podId, tab: 'players' } }} />;
}
