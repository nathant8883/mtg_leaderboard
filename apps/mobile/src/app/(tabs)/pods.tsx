import { authSwitchPodMutation, podsGetUserPodsOptions } from '@podpal/api-client/query';
import { colors } from '@podpal/tokens';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pressable, RefreshControl, StyleSheet, View } from 'react-native';

import { AppText, Card, EmptyState, Loading, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth/AuthProvider';

export default function PodsScreen() {
  const { player, refreshPlayer } = useAuth();
  const queryClient = useQueryClient();
  const pods = useQuery(podsGetUserPodsOptions());
  const switchPod = useMutation({
    ...authSwitchPodMutation(),
    onSuccess: async () => {
      await refreshPlayer();
      // Every pod-scoped screen refetches for the new pod
      await queryClient.invalidateQueries();
    },
  });

  if (pods.isPending) return <Loading />;

  return (
    <Screen refreshControl={<RefreshControl refreshing={pods.isRefetching} onRefresh={() => void pods.refetch()} />}>
      <AppText variant="title">Pods</AppText>
      {(pods.data ?? []).length === 0 && <EmptyState title="You're not in any pods yet" />}
      {pods.data?.map((pod) => {
        const current = pod.id === player?.current_pod_id;
        return (
          <Pressable
            key={pod.id}
            disabled={current || switchPod.isPending}
            onPress={() => switchPod.mutate({ query: { pod_id: pod.id } })}
          >
            <Card style={[styles.row, current && styles.current]}>
              <View style={styles.info}>
                <AppText variant="heading">{pod.name}</AppText>
                <AppText variant="muted">
                  {pod.member_count} members{pod.is_admin ? ' · Admin' : ''}
                </AppText>
              </View>
              {current && <AppText style={styles.badge}>Current</AppText>}
            </Card>
          </Pressable>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  current: { borderColor: colors.primary },
  info: { flex: 1, gap: 2 },
  badge: { color: colors.primary, fontWeight: '600' },
});
