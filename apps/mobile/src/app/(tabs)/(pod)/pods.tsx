import type { PodSummary } from '@podpal/api-client';
import { podsGetPendingInvitesOptions, podsGetUserPodsOptions } from '@podpal/api-client/query';
import { legacyColors as colors, legacyFontSizes as fontSizes, legacySpacing as spacing } from '@podpal/tokens';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { ChevronRight, Mail, Plus } from 'lucide-react-native';
import { Alert, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { PlayerAvatar } from '@/components/display/PlayerAvatar';
import { ErrorState } from '@/components/display/Section';
import { AppText, Button, Card, EmptyState, Loading, Screen } from '@/components/ui';
import { apiErrorMessage } from '@/features/manage/apiError';
import { Chip, HeaderIconButton, manageStyles, PillButton } from '@/features/manage/parts';
import { useSwitchPod } from '@/features/manage/podSwitch';
import { usePullToRefresh } from '@/features/stats/usePullToRefresh';
import { useAuth } from '@/lib/auth/AuthProvider';

const newPod = () => router.push('/pod/new');

export default function PodsScreen() {
  const { player } = useAuth();
  const pods = useQuery(podsGetUserPodsOptions());
  const invites = useQuery(podsGetPendingInvitesOptions());
  const { refreshing, onRefresh } = usePullToRefresh([pods, invites]);
  // Switching refreshes the profile, then refetches every (pod-scoped) query
  const switchPod = useSwitchPod();

  if (pods.isPending) return <Loading />;

  const inviteCount = invites.data?.length ?? 0;

  return (
    <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}>
      <View style={styles.titleRow}>
        <AppText variant="title">Pods</AppText>
        <HeaderIconButton icon={Plus} label="New Pod" onPress={newPod} />
      </View>

      {inviteCount > 0 && (
        <Pressable onPress={() => router.push('/invites')} accessibilityRole="button">
          {({ pressed }) => (
            <Card style={[styles.banner, pressed && styles.pressed]}>
              <Mail color={colors.warning} size={20} />
              <Text style={styles.bannerText}>{inviteCount === 1 ? '1 pod invite' : `${inviteCount} pod invites`}</Text>
              <ChevronRight color={colors.warning} size={18} />
            </Card>
          )}
        </Pressable>
      )}

      {pods.isError && !pods.data ? (
        <ErrorState onRetry={() => void pods.refetch()} />
      ) : (pods.data ?? []).length === 0 ? (
        <>
          <EmptyState title="You're not in any pods yet" />
          <Button label="Create a Pod" onPress={newPod} />
        </>
      ) : (
        pods.data?.map((pod) => (
          <PodRow
            key={pod.id}
            pod={pod}
            current={pod.id === player?.current_pod_id}
            switching={switchPod.isPending}
            onSwitch={() =>
              switchPod.mutate(
                { query: { pod_id: pod.id } },
                { onError: (e) => Alert.alert("Couldn't switch pod", apiErrorMessage(e, 'Try again.')) },
              )
            }
          />
        ))
      )}
    </Screen>
  );
}

function PodRow({
  pod,
  current,
  switching,
  onSwitch,
}: {
  pod: PodSummary;
  current: boolean;
  switching: boolean;
  onSwitch: () => void;
}) {
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/pod/[podId]', params: { podId: pod.id } })}
      accessibilityRole="button"
      accessibilityLabel={pod.name}
    >
      {({ pressed }) => (
        <Card style={[manageStyles.row, current && styles.current, pressed && styles.pressed]}>
          <PlayerAvatar name={pod.name} customAvatar={pod.custom_image} size={44} />
          <View style={[manageStyles.grow, styles.info]}>
            <AppText variant="heading" numberOfLines={1}>
              {pod.name}
            </AppText>
            <View style={manageStyles.row}>
              <AppText variant="muted">{pod.member_count} members</AppText>
              {pod.is_admin && <Chip label="Admin" />}
            </View>
          </View>
          {current ? (
            <Text style={styles.currentLabel}>Current</Text>
          ) : (
            <PillButton label="Switch" tone="primary" onPress={onSwitch} disabled={switching} />
          )}
        </Card>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderColor: colors.warning,
    backgroundColor: 'rgba(245,158,11,0.08)',
  },
  bannerText: { flex: 1, color: colors.warning, fontSize: fontSizes.md, fontWeight: '600' },
  current: { borderColor: colors.primary },
  currentLabel: { color: colors.primary, fontWeight: '600' },
  info: { gap: 2 },
  pressed: { opacity: 0.8 },
});
