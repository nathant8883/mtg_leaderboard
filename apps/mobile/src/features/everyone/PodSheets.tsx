/** Everyone's ways into a pod: joining by invite code, and Start a pod, by its name. */
import { podsJoinPod } from '@podpal/api-client';
import { formatInviteCode } from '@podpal/core';
import { useState } from 'react';
import { View } from 'react-native';

import { inviteCodeReady } from '@/features/everyone/hero';
import { apiErrorMessage } from '@/features/manage/apiError';
import { useCreatePod } from '@/features/manage/pods/podMutations';
import { useSwitchPod } from '@/features/manage/podSwitch';
import { podNameError } from '@/features/manage/validation';
import { makeStyles } from '@/theme';
import { Button, Sheet, showToast, TextField } from '@/ui';

/** Join a pod by its invite code. The pod joined becomes the current one. */
export function useJoinByCode() {
  const { mutateAsync: switchTo } = useSwitchPod();
  const [code, setCode] = useState('');
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = inviteCodeReady(code);

  const change = (value: string) => {
    setCode(formatInviteCode(value));
    setError(null);
  };

  const join = async () => {
    if (!ready || joining) return;
    setJoining(true);
    setError(null);
    try {
      const { data, error: problem, response } = await podsJoinPod({ body: { code: formatInviteCode(code) } });
      if (!data) {
        setError(response?.status === 404 ? 'No pod has this code' : apiErrorMessage(problem, "Couldn't join"));
        return;
      }
      showToast(`Joined ${data.pod_name}`);
      await switchTo({ query: { pod_id: data.pod_id } });
    } catch (problem) {
      setError(apiErrorMessage(problem, "Couldn't join"));
    } finally {
      setJoining(false);
    }
  };

  return { code, change, ready, joining, error, join };
}

export interface StartPodSheetProps {
  open: boolean;
  onClose: () => void;
  /** After the pod is made, in place of `onClose`. */
  onStarted?: () => void;
}

/** Start a pod: its name, then Start. The new pod becomes the current one. */
export function StartPodSheet({ open, onClose, onStarted }: StartPodSheetProps) {
  return (
    <Sheet open={open} onClose={onClose} title="Start a pod" testID="start-pod-sheet">
      {open ? <StartPodForm onStarted={onStarted ?? onClose} /> : null}
    </Sheet>
  );
}

function StartPodForm({ onStarted }: { onStarted: () => void }) {
  const styles = useStyles();
  const create = useCreatePod();
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);

  const start = async () => {
    const invalid = podNameError(name);
    setError(invalid);
    if (invalid || create.isPending) return;
    try {
      await create.mutateAsync({ query: { name: name.trim() } });
      showToast('Pod created');
      onStarted();
    } catch (problem) {
      showToast(apiErrorMessage(problem, "Couldn't create the pod"));
    }
  };

  return (
    <View style={styles.form}>
      <TextField
        label="Name"
        value={name}
        onChangeText={(value) => {
          setName(value);
          setError(null);
        }}
        error={error}
        editable={!create.isPending}
        autoFocus
        autoCapitalize="words"
        returnKeyType="go"
        onSubmitEditing={() => void start()}
        testID="start-pod-name"
      />
      <Button block loading={create.isPending} onPress={() => void start()} testID="start-pod">
        Start
      </Button>
    </View>
  );
}

const useStyles = makeStyles(({ space }) => ({
  // The design: the name field 18 over Start
  form: { gap: 18, paddingTop: 6, paddingBottom: space[2] },
}));
