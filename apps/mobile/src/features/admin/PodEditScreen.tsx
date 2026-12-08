/**
 * A pod, from Admin's Pods: its picture and name, its players, games and seasons, who is an
 * admin (a tap on the tag changes it), Invite, and delete.
 */
import { podsDeletePod, type PodMember, type PodSummary } from '@podpal/api-client';
import { podsGetPodMembersOptions } from '@podpal/api-client/query';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { seasonsPlayed, useAdminGames, useMyPods, useSeasonList } from '@/features/admin/adminData';
import { AddRow, DangerRow, NavBar, PhotoPencil, TagChip } from '@/features/admin/parts';
import { holdDelete } from '@/features/admin/pendingDeletes';
import { apiErrorMessage } from '@/features/manage/apiError';
import { pickPodImage } from '@/features/manage/pickImage';
import { useMemberMutations, useUpdatePod } from '@/features/manage/pods/podMutations';
import { podNameError } from '@/features/manage/validation';
import { makeStyles } from '@/theme';
import { Avatar, avatarSrc, EmptyState, Figures, Group, LoadFailed, Loading, Press, Row, Screen, Section, showToast, TextField } from '@/ui';

function leave() {
  if (router.canGoBack()) router.back();
  else router.replace({ pathname: '/admin', params: { tab: 'pods' } });
}

export function PodEditScreen({ podId }: { podId: string }) {
  const styles = useStyles();
  const pods = useMyPods();
  const pod = pods.data?.find((one) => one.id === podId);

  if (pod) return <PodEditor key={pod.id} pod={pod} />;
  return (
    <Screen header={<NavBar leading="back" onLeading={leave} title="Pod" />}>
      {pods.isPending ? (
        <Loading />
      ) : pods.isError ? (
        <LoadFailed onRetry={() => void pods.refetch()} />
      ) : (
        <EmptyState icon="users" title="Pod not found" style={styles.empty} />
      )}
    </Screen>
  );
}

function PodEditor({ pod }: { pod: PodSummary }) {
  const styles = useStyles();
  const members = useQuery(podsGetPodMembersOptions({ path: { pod_id: pod.id } }));
  const games = useAdminGames();
  const seasons = useSeasonList();
  const update = useUpdatePod();
  const { promote, demote } = useMemberMutations();

  const [name, setName] = useState(pod.name);
  const [picture, setPicture] = useState(pod.custom_image ?? '');
  const [choosing, setChoosing] = useState(false);
  // Admin tags changed here, by player, until Save
  const [admins, setAdmins] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const podGames = games.byPod[pod.id] ?? [];
  const isAdmin = (member: PodMember) => admins[member.player_id] ?? member.is_admin;

  const choosePicture = async () => {
    setChoosing(false);
    try {
      const picked = await pickPodImage();
      if (picked) setPicture(picked);
    } catch (problem) {
      showToast(problem instanceof Error ? problem.message : "Couldn't load that picture");
    }
  };

  const save = async () => {
    const invalid = podNameError(name);
    setError(invalid);
    if (invalid || saving) return;
    setSaving(true);
    try {
      const body = {
        ...(name.trim() !== pod.name ? { name: name.trim() } : {}),
        // An empty picture takes the pod's away
        ...(picture !== (pod.custom_image ?? '') ? { custom_image: picture } : {}),
      };
      if (Object.keys(body).length > 0) await update.mutateAsync({ path: { pod_id: pod.id }, body });
      for (const member of members.data ?? []) {
        const wanted = admins[member.player_id];
        if (wanted === undefined || wanted === member.is_admin) continue;
        const path = { pod_id: pod.id, player_id: member.player_id };
        await (wanted ? promote : demote).mutateAsync({ path });
      }
      showToast('Pod saved');
      leave();
    } catch (problem) {
      showToast(apiErrorMessage(problem, "Couldn't save the pod"));
      setSaving(false);
    }
  };

  const remove = () => {
    const id = pod.id;
    leave();
    holdDelete('pod', id, 'Pod deleted', () => podsDeletePod({ path: { pod_id: id }, throwOnError: true }), "Couldn't delete the pod");
  };

  return (
    <Screen
      header={<NavBar leading="back" onLeading={leave} title="Pod" action="Save" onAction={() => void save()} actionBusy={saving} />}
      scrollProps={{ keyboardShouldPersistTaps: 'handled' }}
    >
      <View style={styles.who}>
        <PhotoPencil name={name} src={picture || null} label="Picture" onPress={() => (picture ? setChoosing(!choosing) : void choosePicture())} />
        <TextField
          label="Name"
          value={name}
          onChangeText={(value) => {
            setName(value);
            setError(null);
          }}
          error={error}
          fieldStyle={styles.name}
        />
      </View>

      {choosing ? (
        <Group style={styles.choices}>
          <Row plain title="Choose picture" onPress={() => void choosePicture()} />
          <Row
            plain
            title="Remove picture"
            onPress={() => {
              setChoosing(false);
              setPicture('');
            }}
          />
        </Group>
      ) : null}

      <Figures
        style={styles.figures}
        columns={3}
        items={[
          { key: 'players', value: members.data?.length ?? pod.member_count, label: 'Players' },
          { key: 'games', value: podGames.length, label: 'Games' },
          { key: 'seasons', value: seasonsPlayed(podGames, seasons.data?.seasons ?? []), label: 'Seasons' },
        ]}
      />

      <Section title="Players" style={styles.section}>
        {members.isPending ? (
          <Loading />
        ) : members.isError && !members.data ? (
          <LoadFailed onRetry={() => void members.refetch()} />
        ) : (
          <Group>
            {(members.data ?? []).map((member) => {
              const admin = isAdmin(member);
              return (
                <Row
                  key={member.player_id}
                  leading={<Avatar name={member.player_name} src={avatarSrc(member.custom_avatar, member.picture)} size="s" decorative />}
                  title={member.player_name}
                  trailing={
                    <Press
                      role="switch"
                      state={{ checked: admin }}
                      label={`${member.player_name} admin`}
                      hitSlop={10}
                      onPress={() => setAdmins({ ...admins, [member.player_id]: !admin })}
                    >
                      <TagChip tone={admin ? 'accent' : 'outline'}>Admin</TagChip>
                    </Press>
                  }
                />
              );
            })}
            <AddRow href={{ pathname: '/admin/pod/[podId]/invite', params: { podId: pod.id } }}>Invite</AddRow>
          </Group>
        )}
      </Section>

      <DangerRow onPress={remove} style={styles.delete}>
        Delete pod
      </DangerRow>
    </Screen>
  );
}

const useStyles = makeStyles(({ space }) => ({
  empty: { marginTop: space[4] },
  who: { flexDirection: 'row', alignItems: 'flex-end', gap: space[4], marginTop: space[2] },
  name: { flex: 1 },
  choices: { marginTop: space[4] },
  figures: { marginTop: 22 },
  section: { marginTop: space[6] },
  delete: { marginTop: 22 },
}));
