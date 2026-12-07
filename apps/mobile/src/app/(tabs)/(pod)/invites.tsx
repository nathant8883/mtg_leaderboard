import { podsGetPendingInvitesOptions } from '@podpal/api-client/query';
import { useQuery } from '@tanstack/react-query';
import { Stack } from 'expo-router';

import { InviteList } from '@/features/manage/pods/InviteList';
import { usePullToRefresh } from '@/features/stats/usePullToRefresh';
import { EmptyState, Group, LoadFailed, Screen } from '@/ui';

/** Your pending pod invites. */
export default function InvitesScreen() {
  const invites = useQuery(podsGetPendingInvitesOptions());
  const { refreshing, onRefresh } = usePullToRefresh([invites]);
  return (
    <>
      <Stack.Screen options={{ title: 'Invites' }} />
      <Screen refreshing={refreshing} onRefresh={onRefresh} contentStyle={{ paddingTop: 16 }}>
        {invites.isPending ? null : invites.isError && !invites.data ? (
          <LoadFailed onRetry={() => void invites.refetch()} />
        ) : invites.data.length === 0 ? (
          <EmptyState icon="users" title="No invites" />
        ) : (
          <Group>
            <InviteList invites={invites.data} />
          </Group>
        )}
      </Screen>
    </>
  );
}
