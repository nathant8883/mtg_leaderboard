import { podsGetPendingInvitesOptions } from '@podpal/api-client/query';
import { useQuery } from '@tanstack/react-query';
import { Stack } from 'expo-router';

import { ErrorState } from '@/components/display/Section';
import { Card, EmptyState, Loading } from '@/components/ui';
import { FormScroll } from '@/features/manage/parts';
import { InviteList } from '@/features/manage/pods/InviteList';
import { usePullToRefresh } from '@/features/stats/usePullToRefresh';

export default function InvitesScreen() {
  const invites = useQuery(podsGetPendingInvitesOptions());
  const { refreshing, onRefresh } = usePullToRefresh([invites]);

  return (
    <>
      <Stack.Screen options={{ title: 'Invites' }} />
      {invites.isPending ? (
        <Loading />
      ) : invites.isError ? (
        <ErrorState onRetry={() => void invites.refetch()} />
      ) : (
        <FormScroll refreshing={refreshing} onRefresh={onRefresh}>
          {invites.data.length === 0 ? (
            <EmptyState title="No pending invites" />
          ) : (
            <Card>
              <InviteList invites={invites.data} />
            </Card>
          )}
        </FormScroll>
      )}
    </>
  );
}
