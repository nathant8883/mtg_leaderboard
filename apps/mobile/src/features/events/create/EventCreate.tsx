/** New tournament or draft for the current pod (port of web's EventCreate) */
import type { EventDraftSet, PodMember } from '@podpal/api-client';
import { eventsGetBusyPlayersOptions, podsGetPodMembersOptions } from '@podpal/api-client/query';
import { legacyColors as colors, legacyFontSizes as fontSizes, legacyRadii as radii, legacySpacing as spacing } from '@podpal/tokens';
import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { router, Stack } from 'expo-router';
import { Check, ImagePlus, Minus, Plus, X } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { PlayerAvatar } from '@/components/display/PlayerAvatar';
import { ErrorState } from '@/components/display/Section';
import { SegmentedControl } from '@/components/display/SegmentedControl';
import { TextField } from '@/components/display/TextField';
import { Button, EmptyState, Loading } from '@/components/ui';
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
import { alpha, eventStyles } from '@/features/events/parts';
import { useEventMutations } from '@/features/events/queries';
import { apiErrorMessage } from '@/features/manage/apiError';
import { ErrorText, FormScroll, PillButton } from '@/features/manage/parts';
import { ImageTooLargeError, pickPodImage } from '@/features/manage/pickImage';
import { useAuth } from '@/lib/auth/AuthProvider';

const TYPES = [
  { value: 'tournament', label: 'Tournament' },
  { value: 'draft', label: 'Draft' },
] as const;

const MODES = [
  { value: 'commander', label: 'Commander' },
  { value: 'limited', label: 'Limited' },
] as const;

export function EventCreate() {
  const { player } = useAuth();
  const podId = player?.current_pod_id ?? '';
  const members = useQuery({ ...podsGetPodMembersOptions({ path: { pod_id: podId } }), enabled: !!podId });
  const busy = useQuery(eventsGetBusyPlayersOptions());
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
  const canSubmit = canCreateEvent({ name, type, playerCount: count, rounds }) && !busy.isPending && !create.isPending;

  const toggle = (id: string) =>
    setSelected((prev) => (prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]));

  const chooseImage = async () => {
    try {
      const picked = await pickPodImage();
      if (picked) setImage(picked);
    } catch (e) {
      Alert.alert(e instanceof ImageTooLargeError ? e.message : "Couldn't use that image");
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
          game_mode: type === 'draft' ? mode : null,
          set_codes: type === 'draft' ? sets.map((s) => s.code) : [],
        },
      },
      {
        onSuccess: (event) => router.replace({ pathname: '/events/[eventId]', params: { eventId: event.id } }),
        onError: (e) => {
          void busy.refetch();
          setError(apiErrorMessage(e, "Couldn't create event"));
        },
      },
    );
  };

  return (
    <>
      <Stack.Screen options={{ title: 'New Event' }} />
      <FormScroll>
        <SegmentedControl options={TYPES} value={type} onChange={setType} />
        {type === 'draft' && <SegmentedControl options={MODES} value={mode} onChange={setMode} />}
        {type === 'draft' && <SetPicker selected={sets} onChange={setSets} disabled={create.isPending} />}

        <TextField label="Name" value={name} onChangeText={setName} maxLength={100} editable={!create.isPending} />

        <View style={styles.field}>
          <Text style={styles.label}>Logo</Text>
          <View style={eventStyles.row}>
            <Pressable
              onPress={() => void chooseImage()}
              accessibilityRole="button"
              accessibilityLabel={image ? 'Change logo' : 'Add logo'}
              style={styles.logo}
            >
              {image ? (
                <Image source={image} style={styles.logoImage} contentFit="cover" />
              ) : (
                <ImagePlus color={colors.textMuted} size={24} />
              )}
            </Pressable>
            {image && <PillButton label="Remove" tone="danger" onPress={() => setImage(null)} />}
          </View>
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>Rounds</Text>
          <View style={eventStyles.row}>
            <Stepper icon="minus" disabled={rounds <= MIN_ROUNDS} onPress={() => setRounds((r) => clampRounds(r - 1))} />
            <Text style={styles.rounds}>{rounds}</Text>
            <Stepper icon="plus" disabled={rounds >= MAX_ROUNDS} onPress={() => setRounds((r) => clampRounds(r + 1))} />
          </View>
        </View>

        <View style={styles.field}>
          <View style={eventStyles.row}>
            <Text style={[styles.label, eventStyles.grow]}>Players</Text>
            <View style={[styles.count, valid && styles.countValid]}>
              {valid && <Check color={colors.success} size={12} />}
              <Text style={[styles.countText, valid && styles.countTextValid]}>
                {count}/{targetPlayerCount(type, count)}
              </Text>
            </View>
            {count > 0 ? (
              <PillButton label="Clear" onPress={() => setSelected([])} />
            ) : (
              <PillButton label="All" onPress={() => setSelected(available.map((m) => m.player_id))} />
            )}
          </View>
          {members.isPending ? (
            <Loading />
          ) : members.isError ? (
            <ErrorState onRetry={() => void members.refetch()} />
          ) : members.data.length === 0 ? (
            <EmptyState title="No pod members" />
          ) : (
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
          )}
        </View>

        <ErrorText>{error}</ErrorText>
        <Button label="Create" onPress={submit} disabled={!canSubmit} loading={create.isPending} />
      </FormScroll>
    </>
  );
}

function Stepper({ icon, disabled, onPress }: { icon: 'plus' | 'minus'; disabled: boolean; onPress: () => void }) {
  const Icon = icon === 'plus' ? Plus : Minus;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={icon === 'plus' ? 'More rounds' : 'Fewer rounds'}
      style={({ pressed }) => [styles.stepper, pressed && styles.pressed, disabled && styles.disabled]}
    >
      <Icon color={colors.text} size={20} />
    </Pressable>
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
  const busy = !!busyIn;
  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected, disabled: busy }}
      accessibilityLabel={busy ? `${member.player_name}, in ${busyIn}` : member.player_name}
      style={[styles.tile, selected && styles.tileSelected, busy && styles.disabled]}
    >
      <View>
        <PlayerAvatar
          name={member.player_name}
          customAvatar={member.custom_avatar}
          picture={member.picture}
          avatar={member.avatar}
          size={40}
        />
        {selected && (
          <View style={styles.tick}>
            <Check color={colors.text} size={10} />
          </View>
        )}
        {busy && (
          <View style={[styles.tick, styles.busyTick]}>
            <X color={colors.text} size={10} />
          </View>
        )}
      </View>
      <Text style={[styles.tileName, selected && styles.tileNameSelected]} numberOfLines={1}>
        {member.player_name}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.sm },
  label: { color: colors.textBody, fontSize: fontSizes.sm, fontWeight: '600' },
  logo: {
    width: 64,
    height: 64,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.border,
    backgroundColor: colors.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  logoImage: { width: '100%', height: '100%' },
  stepper: {
    width: 44,
    height: 44,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rounds: { minWidth: 40, textAlign: 'center', color: colors.text, fontSize: fontSizes.xl, fontWeight: '700', fontVariant: ['tabular-nums'] },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.4 },
  count: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceRaised,
  },
  countValid: { borderColor: alpha(colors.success, 0.4), backgroundColor: alpha(colors.success, 0.15) },
  countText: { color: colors.textMuted, fontSize: fontSizes.xs, fontWeight: '700', fontVariant: ['tabular-nums'] },
  countTextValid: { color: colors.success },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tile: {
    width: '31%',
    alignItems: 'center',
    gap: spacing.xs,
    padding: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceRaised,
  },
  tileSelected: { borderColor: alpha(colors.primary, 0.6), backgroundColor: alpha(colors.primary, 0.12) },
  tick: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  busyTick: { backgroundColor: colors.textFaint },
  tileName: { color: colors.textBody, fontSize: fontSizes.xs, maxWidth: '100%' },
  tileNameSelected: { color: colors.text, fontWeight: '600' },
});
