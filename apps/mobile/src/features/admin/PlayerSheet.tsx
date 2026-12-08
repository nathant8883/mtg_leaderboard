/**
 * A player, from Admin's Players: the photo, the name, their pods and decks; a superuser deletes. New
 * player too. Someone else's real account is there to look at; a guest or myself, to change.
 */
import { playersCreatePlayer, playersDeletePlayer, playersUpdatePlayer, type AdminPlayer, type PodSummary } from '@podpal/api-client';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { View } from 'react-native';

import { DangerRow, LeadIcon, PhotoChoices, PhotoPencil, SettingValue } from '@/features/admin/parts';
import { holdDelete } from '@/features/admin/pendingDeletes';
import { apiErrorMessage } from '@/features/manage/apiError';
import { pickAvatar } from '@/features/manage/pickImage';
import { useAuth } from '@/lib/auth/AuthProvider';
import { makeStyles } from '@/theme';
import { Avatar, avatarSrc, Button, Group, Row, Sheet, showToast, TextField } from '@/ui';

export interface PlayerSheetProps {
  /** The player to edit, 'new' to add one, null when closed. */
  player: AdminPlayer | 'new' | null;
  onClose: () => void;
  /** Their pods. */
  pods: PodSummary[];
  deckCount: number;
  onDecks: (playerId: string) => void;
  onPods: (podIds: string[]) => void;
}

export function PlayerSheet({ player, onClose, pods, deckCount, onDecks, onPods }: PlayerSheetProps) {
  // The sheet keeps what it showed while it slides away
  const [shown, setShown] = useState(player);
  const [opening, setOpening] = useState(0);
  if (player && player !== shown) {
    setShown(player);
    setOpening((count) => count + 1);
  }
  const target = player ?? shown;
  const isNew = target === 'new';
  const locked = target != null && target !== 'new' && !target.can_edit;
  const styles = useStyles();
  const saveRef = useRef<(() => void) | null>(null);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);

  return (
    <Sheet
      open={player != null}
      onClose={onClose}
      title={isNew ? 'New player' : locked ? target.name : 'Edit player'}
      action={
        locked ? undefined : (
          <Button size="s" style={styles.save} onPress={() => saveRef.current?.()} disabled={!ready} loading={busy}>
            Save
          </Button>
        )
      }
    >
      {target ? (
        <PlayerFields
          key={`${isNew ? 'new' : target.id}:${opening}`}
          saveRef={saveRef}
          setBusy={setBusy}
          setReady={setReady}
          player={isNew ? null : target}
          onClose={onClose}
          pods={pods}
          deckCount={deckCount}
          onDecks={onDecks}
          onPods={onPods}
        />
      ) : null}
    </Sheet>
  );
}

function PlayerFields({
  player,
  onClose,
  pods,
  deckCount,
  onDecks,
  onPods,
  saveRef,
  setBusy,
  setReady,
}: Omit<PlayerSheetProps, 'player'> & {
  player: AdminPlayer | null;
  saveRef: RefObject<(() => void) | null>;
  setBusy: (busy: boolean) => void;
  setReady: (ready: boolean) => void;
}) {
  const styles = useStyles();
  const queryClient = useQueryClient();
  const { player: me } = useAuth();
  const locked = player != null && !player.can_edit;
  const [name, setName] = useState(player?.name ?? '');
  // Their own photo: an address or a data URI; null for none
  const [photo, setPhoto] = useState<string | null>(player?.custom_avatar ?? null);
  const [photoChanged, setPhotoChanged] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const ready = name.trim().length > 0;
  useEffect(() => setReady(ready), [ready, setReady]);

  const choosePhoto = async () => {
    setChoosing(false);
    try {
      const picked = await pickAvatar();
      if (picked) {
        setPhoto(picked);
        setPhotoChanged(true);
      }
    } catch (problem) {
      showToast(problem instanceof Error ? problem.message : "Couldn't load that photo");
    }
  };

  const save = async () => {
    const trimmed = name.trim();
    if (!trimmed || locked) return;
    setBusy(true);
    try {
      if (player) {
        await playersUpdatePlayer({
          path: { player_id: player.id },
          body: { name: trimmed, ...(photoChanged ? { custom_avatar: photo ?? '' } : {}) },
          throwOnError: true,
        });
      } else {
        const { data } = await playersCreatePlayer({ body: { name: trimmed }, throwOnError: true });
        if (photo && data?.id) {
          await playersUpdatePlayer({ path: { player_id: String(data.id) }, body: { name: trimmed, custom_avatar: photo }, throwOnError: true });
        }
      }
      showToast(player ? 'Player saved' : 'Player added');
      void queryClient.invalidateQueries();
      onClose();
    } catch (problem) {
      showToast(apiErrorMessage(problem, "Couldn't save the player"));
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    saveRef.current = () => void save();
  });

  const remove = () => {
    if (!player) return;
    const id = player.id;
    onClose();
    holdDelete('player', id, 'Player deleted', () => playersDeletePlayer({ path: { player_id: id }, throwOnError: true }), "Couldn't delete the player");
  };

  return (
    <View style={styles.body}>
      {locked ? (
        <View style={styles.who}>
          <Avatar name={player.name} src={avatarSrc(player.custom_avatar, player.picture)} size="l" decorative />
        </View>
      ) : (
        <View style={styles.who}>
          <PhotoPencil
            name={name}
            src={photo ? photo : photoChanged ? null : avatarSrc(null, player?.picture ?? null)}
            label="Change photo"
            on="surface"
            onPress={() => (photo ? setChoosing(true) : void choosePhoto())}
          />
          <TextField
            label="Name"
            value={name}
            onChangeText={setName}
            autoCorrect={false}
            autoFocus={!player}
            fieldStyle={styles.name}
          />
        </View>
      )}

      <PhotoChoices
        open={choosing}
        noun="photo"
        onClose={() => setChoosing(false)}
        onChoose={() => void choosePhoto()}
        onRemove={() => {
          setChoosing(false);
          setPhoto(null);
          setPhotoChanged(true);
        }}
      />

      {player ? (
        <>
          <Group style={styles.group}>
            <Row
              plain
              leading={<LeadIcon name="users" />}
              title="Pods"
              trailing={<SettingValue>{pods.map((pod) => pod.name).join(', ')}</SettingValue>}
              chevron
              onPress={() => onPods(pods.map((pod) => pod.id))}
            />
            <Row plain leading={<LeadIcon name="deck" />} title="Decks" trailing={<SettingValue>{deckCount}</SettingValue>} chevron onPress={() => onDecks(player.id)} />
          </Group>
          {me?.is_superuser ? (
            <DangerRow onPress={remove} style={styles.delete}>
              Delete player
            </DangerRow>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles(({ colors, space }) => ({
  body: { paddingBottom: space[2] },
  who: { flexDirection: 'row', alignItems: 'flex-end', gap: space[4], marginTop: space[2] },
  name: { flex: 1 },
  save: { minWidth: 64 },
  // Groups on a sheet are raised off it
  group: { marginTop: space[5], backgroundColor: colors.bgRaised },
  delete: { marginTop: 14, backgroundColor: colors.bgRaised },
}));
