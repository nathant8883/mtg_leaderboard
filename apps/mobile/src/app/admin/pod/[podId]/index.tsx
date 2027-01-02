import { Redirect, useLocalSearchParams } from 'expo-router';

/** A pod's old address in Admin. */
export default function AdminPodRoute() {
  const { podId, ...params } = useLocalSearchParams<{ podId: string }>();
  return <Redirect href={{ pathname: '/pod/[podId]', params: { tab: 'settings', ...params, podId } }} />;
}
