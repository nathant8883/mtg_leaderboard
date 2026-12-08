/** A new game night for the current pod, or an existing one's details. */
import type { GameNightDetail } from '@podpal/api-client';
import { podsGetPodMembersOptions } from '@podpal/api-client/query';
import {
  DEFAULT_NIGHT_TITLE,
  defaultNightTimes,
  lengthLabel,
  nightFormTimes,
  nightTimesToApi,
  type NightFormTimes,
} from '@podpal/core';
import { useQuery } from '@tanstack/react-query';
import { router, Stack } from 'expo-router';
import { useState } from 'react';

import { apiErrorMessage } from '@/features/manage/apiError';
import { DateField, TimeField } from '@/features/nights/DateTimeFields';
import { lengthChoices } from '@/features/nights/nightLogic';
import { useNightMutations } from '@/features/nights/queries';
import { useAuth } from '@/lib/auth/AuthProvider';
import { makeStyles } from '@/theme';
import { Avatar, avatarSrc, Button, EmptyState, Field, Screen, Select, showToast, Text, Textarea, TextField } from '@/ui';

export function NightForm({ night }: { night?: GameNightDetail }) {
  const styles = useStyles();
  const { player } = useAuth();
  const podId = night?.pod_id ?? player?.current_pod_id ?? '';
  const members = useQuery({ ...podsGetPodMembersOptions({ path: { pod_id: podId } }), enabled: !!podId });
  const { create, update } = useNightMutations();
  const saving = create.isPending || update.isPending;

  const [title, setTitle] = useState(night?.title ?? DEFAULT_NIGHT_TITLE);
  const [times, setTimes] = useState<NightFormTimes>(() => (night ? nightFormTimes(night) : defaultNightTimes()));
  const [location, setLocation] = useState(night?.location ?? '');
  const [notes, setNotes] = useState(night?.notes ?? '');
  const [host, setHost] = useState<string | null>(night ? (night.host_player_id ?? null) : (player?.id ?? null));
  const [error, setError] = useState<string | null>(null);

  const heading = night ? 'Edit night' : 'New game night';
  const instants = nightTimesToApi(times);
  const canSave = !!title.trim() && !!instants && !saving;

  const hosts = (members.data ?? []).map((member) => ({
    value: member.player_id,
    label: member.player_name,
    leading: <Avatar name={member.player_name} src={avatarSrc(member.custom_avatar, member.picture)} size="s" decorative />,
  }));
  // A host who has left the pod still reads as the host
  if (night?.host_player_id && night.host_name && !hosts.some((option) => option.value === night.host_player_id)) {
    hosts.push({ value: night.host_player_id, label: night.host_name, leading: <Avatar name={night.host_name} size="s" decorative /> });
  }

  const save = () => {
    if (!canSave || !instants) return;
    setError(null);
    const fields = {
      title: title.trim(),
      ...instants,
      location: location.trim(),
      notes: notes.trim(),
      ...(host ? { host_player_id: host } : {}),
    };
    const onError = (problem: unknown) => setError(apiErrorMessage(problem, night ? "Couldn't save the night" : "Couldn't create the night"));
    if (night) {
      update.mutate(
        { path: { night_id: night.id }, body: fields },
        {
          onSuccess: () => {
            showToast('Night saved');
            if (router.canGoBack()) router.back();
            else router.replace({ pathname: '/events/nights/[nightId]', params: { nightId: night.id } });
          },
          onError,
        },
      );
    } else {
      create.mutate(
        { body: { pod_id: podId, ...fields, location: fields.location || null, notes: fields.notes || null } },
        {
          onSuccess: (created) => {
            showToast('Night created');
            router.replace({ pathname: '/events/nights/[nightId]', params: { nightId: created.id } });
          },
          onError,
        },
      );
    }
  };

  if (!podId) {
    return (
      <>
        <Stack.Screen options={{ title: heading }} />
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
      <Stack.Screen options={{ title: heading }} />
      <Screen form>
        <TextField label="Title" value={title} onChangeText={setTitle} maxLength={100} editable={!saving} />
        <Field label="Date">
          <DateField label="Date" value={times.date} onChange={(date) => setTimes((was) => ({ ...was, date }))} disabled={saving} />
        </Field>
        <Field label="Start">
          <TimeField label="Start" value={times.time} onChange={(time) => setTimes((was) => ({ ...was, time }))} disabled={saving} />
        </Field>
        <Field label="Length">
          <Select
            label="Length"
            options={lengthChoices(times.lengthMinutes).map((minutes) => ({ value: minutes, label: lengthLabel(minutes) }))}
            value={times.lengthMinutes}
            onChange={(lengthMinutes) => setTimes((was) => ({ ...was, lengthMinutes }))}
            disabled={saving}
          />
        </Field>
        <TextField label="Where" value={location} onChangeText={setLocation} maxLength={200} editable={!saving} />
        <Field label="Notes">
          <Textarea accessibilityLabel="Notes" value={notes} onChangeText={setNotes} maxLength={1000} editable={!saving} />
        </Field>
        <Field label="Host">
          <Select label="Host" options={hosts} value={host} onChange={setHost} disabled={saving || members.isPending} />
        </Field>

        {error ? (
          <Text variant="bodyS" color="signalLoss" accessibilityRole="alert">
            {error}
          </Text>
        ) : null}
        <Button block style={styles.save} onPress={save} disabled={!canSave} loading={saving}>
          {night ? 'Save' : 'Create night'}
        </Button>
      </Screen>
    </>
  );
}

const useStyles = makeStyles(({ space }) => ({
  empty: { marginTop: space[4] },
  save: { marginTop: space[3] },
}));
