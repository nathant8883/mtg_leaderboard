/**
 * A pod's page: its picture and name, how many players and games, and its members as a grid
 * of faces. Admins also get the Invite tile and the invite code with Share. The button at the
 * top opens pod management.
 */
import { leaderboardGetDashboardStatsOptions, podsGetInviteCodeOptions, podsGetPodMembersOptions, podsGetUserPodsOptions } from '@podpal/api-client/query';
import { useQuery } from '@tanstack/react-query';
import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { apiErrorMessage } from '@/features/manage/apiError';
import { useLeaveOrDeletePod } from '@/features/manage/pods/leavePod';
import { PodCode } from '@/features/manage/pods/PodCode';
import { useSwitchPod } from '@/features/manage/podSwitch';
import { usePullToRefresh } from '@/features/stats/usePullToRefresh';
import { useAuth } from '@/lib/auth/AuthProvider';
import { makeStyles, useTheme } from '@/theme';
import {
  Avatar,
  avatarSrc,
  Button,
  EmptyState,
  Icon,
  IconButton,
  type IconFigure,
  IconFigures,
  Press,
  Screen,
  Sheet,
  showToast,
  Text,
  TopBar,
} from '@/ui';

const back = () => (router.canGoBack() ? router.back() : router.replace('/'));

export function PodScreen({ podId }: { podId: string }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { player } = useAuth();
  const pods = useQuery(podsGetUserPodsOptions());
  const members = useQuery(podsGetPodMembersOptions({ path: { pod_id: podId } }));
  const pod = pods.data?.find((one) => one.id === podId);
  const isCurrent = player?.current_pod_id === podId;
  // Managing is the admins' (and a superuser's); every member has the code
  const canManage = !!pod?.is_admin || !!player?.is_superuser;
  // Every game the pod has played, not only this season's. The stats are the current pod's.
  const games = useQuery({ ...leaderboardGetDashboardStatsOptions({ query: { season: 'all' } }), enabled: isCurrent });
  const code = useQuery({ ...podsGetInviteCodeOptions({ path: { pod_id: podId } }), enabled: !!pod, retry: false });
  const { refreshing, onRefresh } = usePullToRefresh([pods, members, ...(isCurrent ? [games] : []), ...(pod ? [code] : [])]);
  const switchPod = useSwitchPod();
  const [more, setMore] = useState(false);
  const leaving = useLeaveOrDeletePod(pod, () => setMore(false));

  if (!pod) {
    return (
      <>
        <Stack.Screen options={{ headerShown: false }} />
        <Screen>
          <TopBar onBack={back} />
          {pods.isPending ? null : (
            <EmptyState icon="users" title="Pod not found">
              <Button size="s" onPress={() => void pods.refetch()}>
                Try again
              </Button>
            </EmptyState>
          )}
        </Screen>
      </>
    );
  }

  const count = members.data?.length ?? pod.member_count;
  const figures: IconFigure[] = [{ key: 'players', value: count, word: count === 1 ? 'player' : 'players' }];
  const played = isCurrent ? games.data?.total_games : undefined;
  if (played != null) figures.push({ key: 'games', value: played, word: played === 1 ? 'game' : 'games' });

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <Screen refreshing={refreshing} onRefresh={onRefresh} testID="pod">
        <TopBar
          onBack={back}
          actions={
            canManage ? (
              <IconButton icon="edit" label="Manage pod" href={{ pathname: '/pod/[podId]/edit', params: { podId } }} />
            ) : (
              <IconButton icon="more" label="More" onPress={() => setMore(true)} />
            )
          }
        />

        <View style={styles.head}>
          <Avatar name={pod.name} src={pod.custom_image} size={96} decorative />
          <Text variant="displayL" align="center" accessibilityRole="header" style={styles.title}>
            {pod.name}
          </Text>
          {/* Both counts arrive together, so neither moves the other */}
          <View style={styles.figures}>{isCurrent && games.isPending ? null : <IconFigures items={figures} />}</View>
        </View>

        {isCurrent ? null : (
          <Button
            variant="secondary"
            style={styles.switch}
            loading={switchPod.isPending}
            onPress={() =>
              switchPod.mutate({ query: { pod_id: podId } }, { onError: (error) => showToast(apiErrorMessage(error, "Couldn't switch pods")) })
            }
          >
            Switch to pod
          </Button>
        )}

        <View style={styles.members}>
          {(members.data ?? []).map((member) => (
            <Press
        scale={0.98}
              key={member.player_id}
              href={{ pathname: '/players/[playerId]', params: { playerId: member.player_id } }}
              label={member.is_admin ? `${member.player_name}, admin` : member.player_name}
              style={styles.member}
            >
              <Avatar name={member.player_name} src={avatarSrc(member.custom_avatar, member.picture)} size={64} me={member.player_id === player?.id} decorative />
              <Text variant="bodyS" numberOfLines={1} style={styles.memberName}>
                {member.player_name}
              </Text>
              {member.is_admin ? (
                <View style={styles.crown}>
                  <Icon name="crown" size={14} color={colors.accent} />
                </View>
              ) : null}
            </Press>
          ))}
          {canManage && members.data ? (
            <Press scale={0.98} href={{ pathname: '/pod/[podId]/invite', params: { podId } }} label="Invite" role="button" testID="pod-invite" style={styles.member}>
              <Avatar name="Invite" size={64} tone="plain" decorative>
                <Icon name="plus" size={24} />
              </Avatar>
              <Text variant="bodyS" color="textSecondary" numberOfLines={1} style={styles.memberName}>
                Invite
              </Text>
            </Press>
          ) : null}
        </View>

        <PodCode podId={podId} podName={pod.name} />
      </Screen>

      <Sheet open={more} onClose={() => setMore(false)} title={pod.name}>
        <View style={styles.sheet}>
          <Button variant="danger" block loading={leaving.busy} onPress={leaving.ask}>
            {leaving.label}
          </Button>
        </View>
      </Sheet>
    </>
  );
}

const useStyles = makeStyles(({ colors, radius, space, type }) => ({
  head: { alignItems: 'center', gap: space[3], marginTop: space[1] },
  title: { maxWidth: '100%', letterSpacing: -0.3 },
  figures: { minHeight: 20, marginTop: -2, justifyContent: 'center' },
  switch: { marginTop: space[5] },
  members: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 18, marginTop: 26, marginHorizontal: -space[1] },
  member: { width: '25%', alignItems: 'center', gap: 6, paddingHorizontal: space[1] },
  memberName: { maxWidth: '100%' },
  // On the pod's admins
  crown: { position: 'absolute', top: -6, right: space[3] },
  sheet: { gap: space[2], paddingTop: space[3], paddingBottom: space[4] },
}));
