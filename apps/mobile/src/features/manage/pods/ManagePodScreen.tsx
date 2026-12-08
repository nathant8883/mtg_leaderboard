/**
 * Pod management, from the pencil on the pod page. An admin renames the pod, sets its picture
 * and description, invites, promotes, demotes and removes members, and connects the pod's
 * Discord; the creator deletes the pod; everyone else leaves it. A member who is not an admin sees only Leave pod.
 */
import type { PodMember, PodSummary } from '@podpal/api-client';
import { podsGetPodMembersOptions, podsGetUserPodsOptions } from '@podpal/api-client/query';
import { canManagePodMember, podMemberRole } from '@podpal/core';
import { useQuery } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { apiErrorMessage } from '@/features/manage/apiError';
import { confirmDestructive } from '@/features/manage/confirm';
import { useLeaveOrDeletePod } from '@/features/manage/pods/leavePod';
import { PodFields, PodPictureField } from '@/features/manage/pods/PodForm';
import { useMemberMutations, useUpdatePod } from '@/features/manage/pods/podMutations';
import { podNameError } from '@/features/manage/validation';
import { PodDiscord } from '@/features/nights/PodDiscord';
import { usePullToRefresh } from '@/features/stats/usePullToRefresh';
import { useAuth } from '@/lib/auth/AuthProvider';
import { makeStyles } from '@/theme';
import { Avatar, avatarSrc, Button, EmptyState, Group, Icon, Row, Screen, Section, Sheet, showToast } from '@/ui';

export function ManagePodScreen({ podId }: { podId: string }) {
  const styles = useStyles();
  const { player } = useAuth();
  const pods = useQuery(podsGetUserPodsOptions());
  const members = useQuery(podsGetPodMembersOptions({ path: { pod_id: podId } }));
  const { refreshing, onRefresh } = usePullToRefresh([pods, members]);
  const pod = pods.data?.find((one) => one.id === podId);
  const canManage = !!pod?.is_admin || !!player?.is_superuser;
  const leaving = useLeaveOrDeletePod(pod);
  const [selected, setSelected] = useState<PodMember | null>(null);

  return (
    <>
      <Stack.Screen options={{ title: canManage ? 'Manage pod' : (pod?.name ?? '') }} />
      <Screen form refreshing={refreshing} onRefresh={onRefresh}>
        {!pod ? (
          pods.isPending ? null : (
            <EmptyState icon="users" title="Pod not found">
              <Button size="s" onPress={() => void pods.refetch()}>
                Try again
              </Button>
            </EmptyState>
          )
        ) : (
          <>
            {canManage ? (
              <>
                <PodDetailsForm key={pod.id} pod={pod} />
                <Section title="Members">
                  <Group>
                    {(members.data ?? []).map((member) => {
                      const manageable = canManagePodMember(member, player?.id, canManage);
                      return (
                        <Row
                          key={member.player_id}
                          leading={
                            <Avatar
                              name={member.player_name}
                              src={avatarSrc(member.custom_avatar, member.picture)}
                              me={member.player_id === player?.id}
                              decorative
                            />
                          }
                          title={member.player_name}
                          sub={podMemberRole(member) ?? undefined}
                          chevron={manageable}
                          onPress={manageable ? () => setSelected(member) : undefined}
                        />
                      );
                    })}
                    <Row
                      leading={
                        <Avatar name="Invite" tone="plain" decorative>
                          <Icon name="plus" size={20} />
                        </Avatar>
                      }
                      title="Invite"
                      href={{ pathname: '/pod/[podId]/invite', params: { podId } }}
                      testID="manage-invite"
                    />
                  </Group>
                </Section>
                <PodDiscord podId={pod.id} />
              </>
            ) : null}

            <Button variant="danger" style={styles.leave} loading={leaving.busy} onPress={leaving.ask}>
              {leaving.label}
            </Button>
          </>
        )}
      </Screen>

      <MemberSheet podId={podId} member={selected} onClose={() => setSelected(null)} />
    </>
  );
}

function PodDetailsForm({ pod }: { pod: PodSummary }) {
  const styles = useStyles();
  const update = useUpdatePod();
  const [name, setName] = useState(pod.name);
  const [description, setDescription] = useState(pod.description ?? '');
  const [picture, setPicture] = useState(pod.custom_image ?? '');
  const [error, setError] = useState<string | null>(null);

  const changes = {
    name: name.trim() !== pod.name ? name.trim() : undefined,
    description: description.trim() !== (pod.description ?? '') ? description.trim() : undefined,
    // An empty picture takes the pod's away
    custom_image: picture !== (pod.custom_image ?? '') ? picture : undefined,
  };
  const dirty = changes.name !== undefined || changes.description !== undefined || changes.custom_image !== undefined;

  const save = () => {
    const invalid = podNameError(name);
    setError(invalid);
    if (invalid || !dirty) return;
    update.mutate(
      { path: { pod_id: pod.id }, body: changes },
      { onSuccess: () => showToast('Pod updated'), onError: (problem) => showToast(apiErrorMessage(problem, "Couldn't update the pod")) },
    );
  };

  return (
    <View style={styles.form}>
      <PodPictureField name={name} value={picture} onChange={setPicture} disabled={update.isPending} />
      <PodFields
        name={name}
        onName={(value) => {
          setName(value);
          setError(null);
        }}
        description={description}
        onDescription={setDescription}
        error={error}
        disabled={update.isPending}
      />
      <Button disabled={!dirty} loading={update.isPending} onPress={save} testID="pod-save">
        Save
      </Button>
    </View>
  );
}

function MemberSheet({ podId, member, onClose }: { podId: string; member: PodMember | null; onClose: () => void }) {
  const styles = useStyles();
  const { promote, demote, remove } = useMemberMutations();
  const busy = promote.isPending || demote.isPending || remove.isPending;
  // The sheet keeps its words while it slides away
  const [shown, setShown] = useState(member);
  if (member && member !== shown) setShown(member);

  const done = (said: string) => ({
    onSuccess: () => {
      showToast(said);
      onClose();
    },
    onError: (problem: unknown) => showToast(apiErrorMessage(problem, "Couldn't change them")),
  });

  return (
    <Sheet open={member != null} onClose={onClose} title={shown?.player_name}>
      {shown ? (
        <View style={styles.sheet}>
          {shown.is_admin ? (
            <Button
              variant="secondary"
              block
              loading={demote.isPending}
              disabled={busy}
              onPress={() => demote.mutate({ path: { pod_id: podId, player_id: shown.player_id } }, done(`${shown.player_name} is no longer an admin`))}
            >
              Remove admin
            </Button>
          ) : (
            <Button
              variant="secondary"
              block
              loading={promote.isPending}
              disabled={busy}
              onPress={() => promote.mutate({ path: { pod_id: podId, player_id: shown.player_id } }, done(`${shown.player_name} is now an admin`))}
            >
              Make admin
            </Button>
          )}
          <Button
            variant="danger"
            block
            loading={remove.isPending}
            disabled={busy}
            onPress={() =>
              confirmDestructive(`Remove ${shown.player_name}?`, 'Remove', () =>
                remove.mutate({ path: { pod_id: podId, player_id: shown.player_id } }, done(`${shown.player_name} removed`)),
              )
            }
          >
            Remove from pod
          </Button>
        </View>
      ) : null}
    </Sheet>
  );
}

const useStyles = makeStyles(({ space }) => ({
  form: { gap: space[4] },
  leave: { marginTop: space[6] },
  sheet: { gap: space[2], paddingTop: space[3], paddingBottom: space[4] },
}));
