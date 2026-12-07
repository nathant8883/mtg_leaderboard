import { podsGetPendingInvitesOptions, podsGetUserPodsOptions } from '@podpal/api-client/query';
import { useQuery } from '@tanstack/react-query';
import { router, Stack } from 'expo-router';

import { PodsList } from '@/features/manage/pods/PodsList';
import { usePullToRefresh } from '@/features/stats/usePullToRefresh';
import { Screen } from '@/ui';

/** Your pods as a page: the same list the sheet on home's header holds. */
export default function PodsScreen() {
  const pods = useQuery(podsGetUserPodsOptions());
  const invites = useQuery(podsGetPendingInvitesOptions());
  const { refreshing, onRefresh } = usePullToRefresh([pods, invites]);
  return (
    <>
      <Stack.Screen options={{ title: 'Pods' }} />
      <Screen refreshing={refreshing} onRefresh={onRefresh} contentStyle={{ paddingTop: 16 }}>
        <PodsList onNewPod={() => router.push('/pod/new')} />
      </Screen>
    </>
  );
}
