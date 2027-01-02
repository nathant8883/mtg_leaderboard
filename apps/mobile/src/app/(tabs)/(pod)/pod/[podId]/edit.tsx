import { Redirect, useLocalSearchParams } from 'expo-router';

/** Pod management's old address. */
export default function ManagePodRoute() {
  const { podId, ...params } = useLocalSearchParams<{ podId: string }>();
  return <Redirect href={{ pathname: '/pod/[podId]', params: { tab: 'settings', ...params, podId } }} />;
}
