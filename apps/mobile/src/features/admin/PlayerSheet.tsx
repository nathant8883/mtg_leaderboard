/**
 * A player, from a pod's Players or All pods': their photo and name (to change, when I may), whether
 * they are an admin of the pod, their profile, decks and pods; Remove from pod; a site admin deletes. New player too.
 */
import {
  playersCreatePlayer,
  playersDeletePlayer,
  playersUpdatePlayer,
  podsRemoveMember,
  type AdminPlayer,
  type PodMember,
  type PodSummary,
} from '@podpal/api-client';
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { DangerItem, LeadIcon, PhotoChoices, PhotoPencil, PodAvatar, SettingValue } from '@/features/admin/parts';
import { heldKey, holdDelete, holdRequest } from '@/features/admin/pendingDeletes';
import { apiErrorMessage } from '@/features/manage/apiError';
import { pickAvatar } from '@/features/manage/pickImage';
import { useMemberMutations } from '@/features/manage/pods/podMutations';
import { SavedField } from '@/features/manage/SavedField';
import { useAuth } from '@/lib/auth/AuthProvider';
import { makeStyles } from '@/theme';
import { Avatar, avatarSrc, Button, Group, Row, Sheet, showToast, Switch, Text, TextField } from '@/ui';

export interface PlayerSheetProps {
  /** The player to open, 'new' to add one, null when closed. */
  player: AdminPlayer | 'new' | null;
  onClose: () => void;
  deckCount: number;
  onDecks: (playerId: string) => void;
  /** Their pods, to go to. Left out, there is no Pods row. */
  pods?: PodSummary[];
  /** The pod whose page this is on; `member` when I may change what they are in it. */
  here?: { podId: string; member: PodMember | null };
}

export function PlayerSheet({ player, ...rest }: PlayerSheetProps) {
  // The sheet keeps what it showed while it slides away
  const [shown, setShown] = useState(player);
  const [opening, setOpening] = useState(0);
  const [wasOpen, setWasOpen] = useState(player != null);
  if (player && player !== shown) setShown(player);
  if ((player != null) !== wasOpen) {
    setWasOpen(player != null);
    if (player != null) setOpening((count) => count + 1);
  }
  const target = player ?? shown;
  const isNew = target === 'new';
  return (
    <Sheet open={player != null} onClose={rest.onClose} title={isNew ? 'New player' : undefined} label={isNew ? undefined : target?.name} testID="player-sheet">
      {isNew ? (
        <NewPlayer key={opening} onClose={rest.onClose} />
      ) : target ? (
        <PlayerFields key={`${target.id}:${opening}`} player={target} {...rest} />
      ) : null}
    </Sheet>
  );
}

async function pickPhoto(): Promise<string | null> {
  try {
    return (await pickAvatar()) ?? null;
  } catch (problem) {
    showToast(problem instanceof Error ? problem.message : "Couldn't load that photo");
    return null;
  }
}

function NewPlayer({ onClose }: { onClose: () => void }) {
  const styles = useStyles();
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [busy, setBusy] = useState(false);

  const choose = async () => {
    setChoosing(false);
    const picked = await pickPhoto();
    if (picked) setPhoto(picked);
  };

  const save = async () => {
    const trimmed = name.trim();
    if (!trimmed || busy) return;
    setBusy(true);
    try {
      const { data } = await playersCreatePlayer({ body: { name: trimmed }, throwOnError: true });
      if (photo && data?.id) {
        await playersUpdatePlayer({ path: { player_id: String(data.id) }, body: { name: trimmed, custom_avatar: photo }, throwOnError: true });
      }
      showToast('Player added');
      void queryClient.invalidateQueries();
      onClose();
    } catch (problem) {
      showToast(apiErrorMessage(problem, "Couldn't save the player"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.body}>
      <View style={styles.who}>
        <PhotoPencil name={name} src={photo} label="Change photo" on="surface" onPress={() => (photo ? setChoosing(true) : void choose())} />
        <TextField label="Name" value={name} onChangeText={setName} autoCorrect={false} autoFocus fieldStyle={styles.name} />
      </View>
      <PhotoChoices
        open={choosing}
        noun="photo"
        onClose={() => setChoosing(false)}
        onChoose={() => void choose()}
        onRemove={() => {
          setChoosing(false);
          setPhoto(null);
        }}
      />
      <Button style={styles.add} onPress={() => void save()} disabled={!name.trim()} loading={busy}>
        Add
      </Button>
    </View>
  );
}

function PlayerFields({ player, onClose, deckCount, onDecks, pods, here }: Omit<PlayerSheetProps, 'player'> & { player: AdminPlayer }) {
  const styles = useStyles();
  const queryClient = useQueryClient();
  const { player: me } = useAuth();
  const { promote, demote } = useMemberMutations();
  const [name, setName] = useState(player.name);
  const [savedName, setSavedName] = useState(player.name);
  // Their own photo: an address or a data URI; null for none
  const [photo, setPhoto] = useState<string | null>(player.custom_avatar ?? null);
  const [choosing, setChoosing] = useState(false);
  const [pickingPod, setPickingPod] = useState(false);
  const member = here?.member ?? null;
  const [admin, setAdmin] = useState(Boolean(member?.is_admin));
  const src = avatarSrc(photo, player.picture);

  const update = async (body: { name: string; custom_avatar?: string }): Promise<boolean> => {
    try {
      await playersUpdatePlayer({ path: { player_id: player.id }, body, throwOnError: true });
      void queryClient.invalidateQueries();
      return true;
    } catch (problem) {
      showToast(apiErrorMessage(problem, "Couldn't save the player"));
      return false;
    }
  };

  const savePhoto = async (next: string | null) => {
    const before = photo;
    setChoosing(false);
    setPhoto(next);
    if (!(await update({ name: savedName, custom_avatar: next ?? '' }))) setPhoto(before);
  };
  const choosePhoto = async () => {
    setChoosing(false);
    const picked = await pickPhoto();
    if (picked) await savePhoto(picked);
  };

  const switchAdmin = (on: boolean) => {
    if (!here) return;
    setAdmin(on);
    (on ? promote : demote).mutate(
      { path: { pod_id: here.podId, player_id: player.id } },
      {
        onError: (problem) => {
          setAdmin(!on);
          showToast(apiErrorMessage(problem, "Couldn't change them"));
        },
      },
    );
  };

  const leaveHere = () => {
    if (!here) return;
    const path = { pod_id: here.podId, player_id: player.id };
    onClose();
    holdRequest({
      keys: [heldKey('member', `${here.podId}/${player.id}`)],
      message: `${savedName} removed`,
      failed: "Couldn't remove them",
      run: () => podsRemoveMember({ path, throwOnError: true }),
    });
  };

  const remove = () => {
    onClose();
    holdDelete(
      'player',
      player.id,
      'Player deleted',
      () => playersDeletePlayer({ path: { player_id: player.id }, throwOnError: true }),
      "Couldn't delete the player",
    );
  };

  const openPod = (podId: string) => {
    onClose();
    router.push({ pathname: '/pod/[podId]', params: { podId } });
  };
  const elsewhere = (pods ?? []).filter((pod) => pod.id !== here?.podId);

  return (
    <View style={styles.body}>
      {player.can_edit ? (
        <View style={styles.who}>
          <PhotoPencil name={name} src={src} label="Change photo" on="surface" onPress={() => (photo ? setChoosing(true) : void choosePhoto())} />
          <SavedField
            label="Name"
            value={savedName}
            required
            onDraft={setName}
            onSave={async (next) => {
              const saved = await update({ name: next });
              if (saved) setSavedName(next);
              return saved;
            }}
            autoCorrect={false}
            fieldStyle={styles.name}
          />
        </View>
      ) : (
        <View style={styles.who}>
          <Avatar name={player.name} src={src} size="l" decorative />
          <Text variant="displayM" numberOfLines={1} accessibilityRole="header" style={styles.name}>
            {player.name}
          </Text>
        </View>
      )}

      <PhotoChoices open={choosing} noun="photo" onClose={() => setChoosing(false)} onChoose={() => void choosePhoto()} onRemove={() => void savePhoto(null)} />

      <Group style={styles.group}>
        {member ? (
          <Row minHeight={52} leading={<LeadIcon name="crown" />}>
            <Switch label="Admin" checked={admin} onChange={switchAdmin} disabled={promote.isPending || demote.isPending} style={styles.switch} />
          </Row>
        ) : null}
        <Row
          minHeight={52}
          leading={<LeadIcon name="profile" />}
          title="Profile"
          chevron
          onPress={() => {
            onClose();
            router.push({ pathname: '/players/[playerId]', params: { playerId: player.id } });
          }}
        />
        <Row
          minHeight={52}
          leading={<LeadIcon name="deck" />}
          title="Decks"
          trailing={<SettingValue>{deckCount}</SettingValue>}
          chevron
          onPress={() => {
            onClose();
            onDecks(player.id);
          }}
        />
        {pods ? (
          <Row
            minHeight={52}
            leading={<LeadIcon name="users" />}
            title="Pods"
            trailing={<SettingValue>{pods.length}</SettingValue>}
            chevron={elsewhere.length > 0}
            onPress={elsewhere.length === 0 ? undefined : pods.length === 1 ? () => openPod(pods[0].id) : () => setPickingPod(true)}
          />
        ) : null}
      </Group>

      {member || me?.is_superuser ? (
        <Group style={styles.out}>
          {member ? <DangerItem onPress={leaveHere}>Remove from pod</DangerItem> : null}
          {me?.is_superuser ? <DangerItem onPress={remove}>Delete player</DangerItem> : null}
        </Group>
      ) : null}

      <Sheet open={pickingPod} onClose={() => setPickingPod(false)} title="Pods">
        <Group plain>
          {(pods ?? []).map((pod) => (
            <Row key={pod.id} flush leading={<PodAvatar name={pod.name} src={pod.custom_image} />} title={pod.name} chevron onPress={() => openPod(pod.id)} />
          ))}
        </Group>
      </Sheet>
    </View>
  );
}

const useStyles = makeStyles(({ colors, space }) => ({
  body: { paddingBottom: space[2] },
  who: { flexDirection: 'row', alignItems: 'center', gap: space[4], marginTop: space[1] },
  name: { flex: 1 },
  add: { marginTop: space[5] },
  switch: { minHeight: 0 },
  // Groups on a sheet are raised off it
  group: { marginTop: space[4], backgroundColor: colors.bgRaised },
  out: { marginTop: space[4], backgroundColor: colors.bgRaised },
}));
