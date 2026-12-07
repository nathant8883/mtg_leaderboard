import { podsGetPendingInvitesOptions } from '@podpal/api-client/query';
import { useQuery } from '@tanstack/react-query';
import { Stack } from 'expo-router';

import { InviteList } from '@/features/manage/pods/InviteList';
import { usePullToRefresh } from '@/features/stats/usePullToRefresh';
import { Button, EmptyState, Group, Screen } from '@/ui';

/** Your pending pod invites. */
export default function InvitesScreen() {
  const invites = useQuery(podsGetPendingInvitesOptions());
  const { refreshing, onRefresh } = usePullToRefresh([invites]);
  return (
    <>
      <Stack.Screen options={{ title: 'Invites' }} />
      <Screen refreshing={refreshing} onRefresh={onRefresh} contentStyle={{ paddingTop: 16 }}>
        {invites.isPending ? null : invites.isError && !invites.data ? (
          <EmptyState icon="users" title="Couldn't load invites">
            <Button size="s" onPress={() => void invites.refetch()}>
              Try again
            </Button>
          </EmptyState>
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
