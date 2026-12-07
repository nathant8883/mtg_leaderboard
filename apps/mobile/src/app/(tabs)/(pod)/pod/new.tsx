import { router, Stack } from 'expo-router';
import { useState } from 'react';

import { TextField } from '@/components/display/TextField';
import { Button } from '@/components/ui';
import { apiErrorMessage } from '@/features/manage/apiError';
import { ErrorText, FormScroll } from '@/features/manage/parts';
import { useCreatePod } from '@/features/manage/pods/podMutations';
import { podNameError } from '@/features/manage/validation';

export default function NewPodScreen() {
  const create = useCreatePod();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    const invalid = podNameError(name);
    setError(invalid);
    if (invalid) return;
    create.mutate(
      { query: { name: name.trim(), description: description.trim() || undefined } },
      {
        onSuccess: () => router.back(),
        onError: (e) => setError(apiErrorMessage(e, "Couldn't create pod")),
      },
    );
  };

  return (
    <>
      <Stack.Screen options={{ title: 'New Pod' }} />
      <FormScroll>
        <TextField label="Name" value={name} onChangeText={setName} autoFocus editable={!create.isPending} />
        <TextField label="Description" value={description} onChangeText={setDescription} multiline editable={!create.isPending} />
        <ErrorText>{error}</ErrorText>
        <Button label="Create" onPress={submit} loading={create.isPending} />
      </FormScroll>
    </>
  );
}
