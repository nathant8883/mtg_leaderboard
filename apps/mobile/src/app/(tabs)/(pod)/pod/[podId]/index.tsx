import type { PodMember } from '@podpal/api-client';
import { podsGetPodMembersOptions, podsGetUserPodsOptions } from '@podpal/api-client/query';
import { legacyColors as colors, legacySpacing as spacing } from '@podpal/tokens';
import { useQuery } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Pencil } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { PlayerAvatar } from '@/components/display/PlayerAvatar';
import { ErrorState, Section } from '@/components/display/Section';
import { Sheet } from '@/components/display/Sheet';
import { Button, Card, Loading } from '@/components/ui';
import { apiErrorMessage } from '@/features/manage/apiError';
import { confirmDestructive } from '@/features/manage/confirm';
import { Chip, FormScroll, HeaderIconButton, manageStyles } from '@/features/manage/parts';
import { useDeletePod, useLeavePod, useMemberMutations } from '@/features/manage/pods/podMutations';
import { useAfterPodChange, useSwitchPod } from '@/features/manage/podSwitch';
import { usePullToRefresh } from '@/features/stats/usePullToRefresh';
import { useAuth } from '@/lib/auth/AuthProvider';

const showError = (title: string) => (error: unknown) => Alert.alert(title, apiErrorMessage(error, 'Try again.'));

export default function PodDetailScreen() {
  const { podId } = useLocalSearchParams<{ podId: string }>();
  const { player } = useAuth();
  const pods = useQuery(podsGetUserPodsOptions());
  const members = useQuery(podsGetPodMembersOptions({ path: { pod_id: podId } }));
  const { refreshing, onRefresh } = usePullToRefresh([pods, members]);
  const switchPod = useSwitchPod();
  const leave = useLeavePod();
  const remove = useDeletePod();
  const afterPodChange = useAfterPodChange();
  const [selected, setSelected] = useState<PodMember | null>(null);

  const pod = pods.data?.find((p) => p.id === podId);
  const isAdmin = !!pod?.is_admin || !!player?.is_superuser;
  const isCurrent = player?.current_pod_id === podId;

  const confirmLeave = () =>
    confirmDestructive(`Leave ${pod?.name}?`, 'Leave', () =>
      leave.mutate({ path: { pod_id: podId } }, { onSuccess: () => router.back(), onError: showError("Couldn't leave pod") }),
    );

  const confirmDelete = () =>
    confirmDestructive(`Delete ${pod?.name}?`, 'Delete', async () => {
      try {
        await remove.mutateAsync({ path: { pod_id: podId } });
        // The API leaves current_pod_id pointing at the deleted pod; move to another one
        const next = pods.data?.find((p) => p.id !== podId);
        if (isCurrent && next) await switchPod.mutateAsync({ query: { pod_id: next.id } });
        else await afterPodChange();
        router.back();
      } catch (e) {
        showError("Couldn't delete pod")(e);
      }
    });

  if (pods.isPending) return <Loading />;
  if (!pod) {
    return (
      <>
        <Stack.Screen options={{ title: '' }} />
        <ErrorState title="Pod not found" onRetry={() => void pods.refetch()} />
      </>
    );
  }

  return (
    <>
      <Stack.Screen
        options={{
          title: '',
          headerRight: isAdmin
            ? () => (
                <HeaderIconButton
                  icon={Pencil}
                  label="Edit Pod"
                  onPress={() => router.push({ pathname: '/pod/[podId]/edit', params: { podId } })}
                />
              )
            : undefined,
        }}
      />
      <FormScroll refreshing={refreshing} onRefresh={onRefresh}>
        <Card style={styles.header}>
          <PlayerAvatar name={pod.name} customAvatar={pod.custom_image} size={64} />
          <View style={manageStyles.grow}>
            <Text style={styles.podName}>{pod.name}</Text>
            {!!pod.description && <Text style={manageStyles.sub}>{pod.description}</Text>}
          </View>
        </Card>

        {!isCurrent && (
          <Button
            label="Switch to Pod"
            onPress={() => switchPod.mutate({ query: { pod_id: podId } }, { onError: showError("Couldn't switch pod") })}
            loading={switchPod.isPending}
          />
        )}
        {isAdmin && (
          <Button
            label="Invite"
            variant="secondary"
            onPress={() => router.push({ pathname: '/pod/[podId]/invite', params: { podId } })}
          />
        )}

        <Section title={`Members (${members.data?.length ?? pod.member_count})`}>
          {members.isPending ? (
            <Loading />
          ) : members.isError ? (
            <ErrorState onRetry={() => void members.refetch()} />
          ) : (
            members.data.map((member) => {
              const manageable = isAdmin && member.player_id !== player?.id && !member.is_creator;
              return (
                <Pressable
                  key={member.player_id}
                  disabled={!manageable}
                  onPress={() => setSelected(member)}
                  accessibilityRole={manageable ? 'button' : undefined}
                  style={({ pressed }) => [manageStyles.row, pressed && styles.pressed]}
                >
                  <PlayerAvatar
                    name={member.player_name}
                    customAvatar={member.custom_avatar}
                    picture={member.picture}
                    avatar={member.avatar}
                    size={40}
                  />
                  <Text style={[manageStyles.name, manageStyles.grow]} numberOfLines={1}>
                    {member.player_name}
                  </Text>
                  {member.is_creator ? (
                    <Chip label="Creator" color={colors.warning} />
                  ) : member.is_admin ? (
                    <Chip label="Admin" />
                  ) : null}
                </Pressable>
              );
            })
          )}
        </Section>

        {pod.is_creator ? (
          <Button label="Delete Pod" variant="danger" onPress={confirmDelete} loading={remove.isPending} />
        ) : (
          <Button label="Leave Pod" variant="danger" onPress={confirmLeave} loading={leave.isPending} />
        )}
      </FormScroll>

      <MemberSheet podId={podId} member={selected} onClose={() => setSelected(null)} />
    </>
  );
}

function MemberSheet({ podId, member, onClose }: { podId: string; member: PodMember | null; onClose: () => void }) {
  const { promote, demote, remove } = useMemberMutations();
  const busy = promote.isPending || demote.isPending || remove.isPending;
  if (!member) return null;

  const path = { pod_id: podId, player_id: member.player_id };
  const options = { onSuccess: onClose, onError: showError("Couldn't update member") };

  return (
    <Sheet visible onClose={onClose} title={member.player_name}>
      {member.is_admin ? (
        <Button label="Remove Admin" variant="secondary" loading={demote.isPending} disabled={busy} onPress={() => demote.mutate({ path }, options)} />
      ) : (
        <Button label="Make Admin" variant="secondary" loading={promote.isPending} disabled={busy} onPress={() => promote.mutate({ path }, options)} />
      )}
      <Button
        label="Remove from Pod"
        variant="danger"
        loading={remove.isPending}
        disabled={busy}
        onPress={() =>
          confirmDestructive(`Remove ${member.player_name}?`, 'Remove', () => remove.mutate({ path }, options))
        }
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  podName: { color: colors.text, fontSize: 22, fontWeight: '700' },
  pressed: { opacity: 0.7 },
});
