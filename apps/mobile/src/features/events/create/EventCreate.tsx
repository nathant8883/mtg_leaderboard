/** New tournament or draft for the current pod (port of web's EventCreate) */
import type { EventDraftSet, PodMember } from '@podpal/api-client';
import { eventsGetBusyPlayersOptions, podsGetPodMembersOptions } from '@podpal/api-client/query';
import { useQuery } from '@tanstack/react-query';
import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { SetPicker } from '@/features/events/create/SetPicker';
import {
  canCreateEvent,
  clampRounds,
  isValidPlayerCount,
  MAX_ROUNDS,
  MIN_ROUNDS,
  targetPlayerCount,
  type EventType,
  type GameMode,
} from '@/features/events/eventLogic';
import { LoadingBlock } from '@/features/events/parts';
import { useEventMutations } from '@/features/events/queries';
import { apiErrorMessage } from '@/features/manage/apiError';
import { ImageTooLargeError, pickPodImage } from '@/features/manage/pickImage';
import { useAuth } from '@/lib/auth/AuthProvider';
import { makeStyles, useTheme } from '@/theme';
import { ArtThumb, Avatar, avatarSrc, Button, EmptyState, Field, Icon, IconButton, Screen, Segmented, showToast, Text, TextField } from '@/ui';

const TYPES = [
  { value: 'tournament', label: 'Tournament' },
  { value: 'draft', label: 'Draft' },
] as const;

const MODES = [
  { value: 'commander', label: 'Commander' },
  { value: 'limited', label: 'Limited' },
] as const;

export function EventCreate() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { player } = useAuth();
  const podId = player?.current_pod_id ?? '';
  const members = useQuery({ ...podsGetPodMembersOptions({ path: { pod_id: podId } }), enabled: !!podId });
  const busy = useQuery({ ...eventsGetBusyPlayersOptions(), enabled: !!podId });
  const { create } = useEventMutations();

  const [type, setType] = useState<EventType>('tournament');
  const [mode, setMode] = useState<GameMode>('commander');
  const [sets, setSets] = useState<EventDraftSet[]>([]);
  const [name, setName] = useState('');
  const [image, setImage] = useState<string | null>(null);
  const [rounds, setRounds] = useState(4);
  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const busyIds = new Set(busy.data?.busy_player_ids ?? []);
  const available = (members.data ?? []).filter((m) => !busyIds.has(m.player_id));
  const count = selected.length;
  const valid = isValidPlayerCount(type, count);
  const draft = type === 'draft';
  const canSubmit = canCreateEvent({ name, type, playerCount: count, rounds }) && !busy.isPending && !create.isPending;

  const toggle = (id: string) =>
    setSelected((prev) => (prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]));

  const chooseImage = async () => {
    try {
      const picked = await pickPodImage();
      if (picked) setImage(picked);
    } catch (e) {
      showToast(e instanceof ImageTooLargeError ? e.message : "Couldn't use that picture");
    }
  };

  const submit = () => {
    if (!canSubmit) return;
    setError(null);
    create.mutate(
      {
        body: {
          name: name.trim(),
          pod_id: podId,
          player_ids: selected,
          round_count: rounds,
          custom_image: image,
          event_type: type,
          game_mode: draft ? mode : null,
          set_codes: draft ? sets.map((s) => s.code) : [],
        },
      },
      {
        onSuccess: (event) => {
          showToast('Event created');
          router.replace({ pathname: '/events/[eventId]', params: { eventId: event.id } });
        },
        onError: (e) => {
          void busy.refetch();
          setError(apiErrorMessage(e, 'Could not create the event'));
        },
      },
    );
  };

  if (!podId) {
    return (
      <>
        <Stack.Screen options={{ title: 'New event' }} />
        <Screen>
          <EmptyState icon="users" title="No pod yet" style={styles.empty}>
            <Button size="s" href="/pod/new">
              Start a pod
            </Button>
          </EmptyState>
        </Screen>
      </>
    );
  }

  return (
    <>
      <Stack.Screen options={{ title: 'New event' }} />
      <Screen contentStyle={styles.form}>
        <Field label="Type">
          <Segmented options={TYPES} value={type} onChange={setType} label="Type" />
        </Field>
        {draft ? (
          <Field label="Game mode">
            <Segmented options={MODES} value={mode} onChange={setMode} label="Game mode" />
          </Field>
        ) : null}
        {draft ? (
          <Field label="Sets">
            <SetPicker selected={sets} onChange={setSets} disabled={create.isPending} />
          </Field>
        ) : null}

        <TextField label="Name" value={name} onChangeText={setName} maxLength={100} editable={!create.isPending} />

        <Field label="Picture">
          {image ? (
            <View style={styles.row}>
              <ArtThumb src={image} width={64} />
              <Button variant="secondary" size="s" onPress={() => void chooseImage()}>
                Change
              </Button>
              <Button variant="danger" size="s" onPress={() => setImage(null)}>
                Remove
              </Button>
            </View>
          ) : (
            <Button variant="secondary" icon="plus" block onPress={() => void chooseImage()}>
              Add picture
            </Button>
          )}
        </Field>

        <Field label="Rounds">
          <View style={styles.row}>
            <IconButton icon="minus" label="Fewer rounds" disabled={rounds <= MIN_ROUNDS} onPress={() => setRounds((r) => clampRounds(r - 1))} />
            <Text variant="statL" align="center" style={styles.rounds} accessibilityLabel={`${rounds} rounds`}>
              {rounds}
            </Text>
            <IconButton icon="plus" label="More rounds" disabled={rounds >= MAX_ROUNDS} onPress={() => setRounds((r) => clampRounds(r + 1))} />
          </View>
        </Field>

        <View style={styles.players}>
          <View style={styles.row}>
            <Text variant="label" color="textSecondary" style={styles.grow}>
              Players
            </Text>
            <View style={styles.tally} accessible accessibilityLabel={`${count} of ${targetPlayerCount(type, count)} players`}>
              {valid ? <Icon name="check" size={14} color={colors.signalGain} /> : null}
              <Text variant="label" tabular color={valid ? 'signalGain' : 'textTertiary'}>
                {count} of {targetPlayerCount(type, count)}
              </Text>
            </View>
          </View>
          {members.isPending ? (
            <LoadingBlock />
          ) : members.isError ? (
            <EmptyState icon="users" title="Players didn't load">
              <Button size="s" onPress={() => void members.refetch()}>
                Try again
              </Button>
            </EmptyState>
          ) : members.data.length === 0 ? (
            <EmptyState icon="users" title="Nobody in this pod yet" />
          ) : (
            <>
              <View style={styles.quick}>
                <Button variant="secondary" size="s" onPress={() => setSelected(available.map((m) => m.player_id))}>
                  Select all
                </Button>
                {count > 0 ? (
                  <Button variant="secondary" size="s" onPress={() => setSelected([])}>
                    Clear
                  </Button>
                ) : null}
              </View>
              <View style={styles.grid}>
                {members.data.map((member) => (
                  <MemberTile
                    key={member.player_id}
                    member={member}
                    selected={selected.includes(member.player_id)}
                    busyIn={busy.data?.busy_player_events[member.player_id]}
                    onPress={() => toggle(member.player_id)}
                  />
                ))}
              </View>
            </>
          )}
        </View>

        {error ? (
          <Text variant="bodyS" color="signalLoss" accessibilityRole="alert">
            {error}
          </Text>
        ) : null}
        <Button block onPress={submit} disabled={!canSubmit} loading={create.isPending}>
          Create event
        </Button>
      </Screen>
    </>
  );
}

function MemberTile({
  member,
  selected,
  busyIn,
  onPress,
}: {
  member: PodMember;
  selected: boolean;
  /** Name of the live event the member is already in */
  busyIn?: string;
  onPress: () => void;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const busy = !!busyIn;
  const on = selected && !busy;
  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on, disabled: busy }}
      accessibilityLabel={busy ? `${member.player_name}, in ${busyIn}` : member.player_name}
      style={[styles.tile, on && styles.tileOn, busy && styles.disabled]}
    >
      <View>
        <Avatar name={member.player_name} src={avatarSrc(member.custom_avatar, member.picture)} decorative />
        {on ? (
          <View style={styles.tick}>
            <Icon name="check" size={12} color={colors.actionPrimaryFg} />
          </View>
        ) : null}
      </View>
      <Text variant="caption" color={on ? 'textPrimary' : 'textSecondary'} numberOfLines={1} style={styles.tileName}>
        {member.player_name}
      </Text>
      {busy ? (
        <Text variant="caption" color="textTertiary" numberOfLines={1} style={styles.tileName}>
          {busyIn}
        </Text>
      ) : null}
    </Pressable>
  );
}

const useStyles = makeStyles(({ colors, radius, space }) => ({
  form: { gap: space[5], paddingTop: space[4] },
  empty: { marginTop: space[4] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  grow: { flex: 1 },
  rounds: { minWidth: 40 },
  players: { gap: 10 },
  tally: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
  quick: { flexDirection: 'row', gap: space[2] },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  tile: {
    width: '31%',
    alignItems: 'center',
    gap: space[1],
    padding: space[2],
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.lineSubtle,
    backgroundColor: colors.bgSurface,
  },
  tileOn: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  disabled: { opacity: 0.38 },
  tick: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 16,
    height: 16,
    borderRadius: radius.full,
    backgroundColor: colors.actionPrimaryBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileName: { maxWidth: '100%' },
}));
