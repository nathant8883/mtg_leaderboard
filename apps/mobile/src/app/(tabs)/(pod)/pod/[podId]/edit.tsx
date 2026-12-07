import type { PodSummary } from '@podpal/api-client';
import { podsGetUserPodsOptions } from '@podpal/api-client/query';
import { legacySpacing as spacing } from '@podpal/tokens';
import { useQuery } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { PlayerAvatar } from '@/components/display/PlayerAvatar';
import { ErrorState } from '@/components/display/Section';
import { TextField } from '@/components/display/TextField';
import { Button, Loading } from '@/components/ui';
import { apiErrorMessage } from '@/features/manage/apiError';
import { ErrorText, FormScroll, PillButton } from '@/features/manage/parts';
import { pickPodImage } from '@/features/manage/pickImage';
import { useUpdatePod } from '@/features/manage/pods/podMutations';
import { podNameError } from '@/features/manage/validation';

export default function EditPodScreen() {
  const { podId } = useLocalSearchParams<{ podId: string }>();
  const pods = useQuery(podsGetUserPodsOptions());
  const pod = pods.data?.find((p) => p.id === podId);

  return (
    <>
      <Stack.Screen options={{ title: 'Edit Pod' }} />
      {pods.isPending ? (
        <Loading />
      ) : !pod ? (
        <ErrorState title="Pod not found" onRetry={() => void pods.refetch()} />
      ) : (
        <EditPodForm pod={pod} />
      )}
    </>
  );
}

function EditPodForm({ pod }: { pod: PodSummary }) {
  const update = useUpdatePod();
  const [name, setName] = useState(pod.name);
  const [description, setDescription] = useState(pod.description ?? '');
  // undefined: unchanged, '': remove, data URI: new image
  const [image, setImage] = useState<string | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);

  const shownImage = image === undefined ? pod.custom_image : image || null;

  const choose = async () => {
    setError(null);
    setPicking(true);
    try {
      const picked = await pickPodImage();
      if (picked) setImage(picked);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't load that photo");
    } finally {
      setPicking(false);
    }
  };

  const submit = () => {
    const invalid = podNameError(name);
    setError(invalid);
    if (invalid) return;
    update.mutate(
      { path: { pod_id: pod.id }, body: { name: name.trim(), description: description.trim(), custom_image: image } },
      {
        onSuccess: () => router.back(),
        onError: (e) => setError(apiErrorMessage(e, "Couldn't save pod")),
      },
    );
  };

  return (
    <FormScroll>
      <View style={styles.imageRow}>
        <PlayerAvatar name={name || pod.name} customAvatar={shownImage} size={80} />
        <View style={styles.imageActions}>
          <PillButton label="Choose Image" tone="primary" onPress={() => void choose()} disabled={picking || update.isPending} />
          {!!shownImage && <PillButton label="Remove" tone="danger" onPress={() => setImage('')} disabled={update.isPending} />}
        </View>
      </View>
      <TextField label="Name" value={name} onChangeText={setName} editable={!update.isPending} />
      <TextField
        label="Description"
        value={description}
        onChangeText={setDescription}
        multiline
        editable={!update.isPending}
      />
      <ErrorText>{error}</ErrorText>
      <Button label="Save" onPress={submit} loading={update.isPending} disabled={picking} />
    </FormScroll>
  );
}

const styles = StyleSheet.create({
  imageRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  imageActions: { gap: spacing.sm, alignItems: 'flex-start' },
});
