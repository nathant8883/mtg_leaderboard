/** Everyone's ways into a pod: Join, by its invite code, and Start a pod, by its name. */
import { podsJoinPod } from '@podpal/api-client';
import { formatInviteCode, INVITE_CODE_LENGTH } from '@podpal/core';
import { useState } from 'react';
import { View } from 'react-native';

import { apiErrorMessage } from '@/features/manage/apiError';
import { useCreatePod } from '@/features/manage/pods/podMutations';
import { useSwitchPod } from '@/features/manage/podSwitch';
import { podNameError } from '@/features/manage/validation';
import { makeStyles } from '@/theme';
import { Button, CodeInput, Sheet, showToast, Text, TextField } from '@/ui';

export interface PodSheetProps {
  open: boolean;
  onClose: () => void;
}

/** Join a pod: the invite code a box a character, then Join. The pod joined becomes the current one. */
export function JoinPodSheet({ open, onClose }: PodSheetProps) {
  return (
    <Sheet open={open} onClose={onClose} title="Join a pod" testID="join-pod-sheet">
      {open ? <JoinPodForm onJoined={onClose} /> : null}
    </Sheet>
  );
}

function JoinPodForm({ onJoined }: { onJoined: () => void }) {
  const styles = useStyles();
  const { mutateAsync: switchTo } = useSwitchPod();
  const [code, setCode] = useState('');
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const complete = code.length === INVITE_CODE_LENGTH;

  const join = async () => {
    if (!complete || joining) return;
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
      onJoined();
    } catch (problem) {
      setError(apiErrorMessage(problem, "Couldn't join"));
    } finally {
      setJoining(false);
    }
  };

  return (
    <View style={styles.form}>
      <View style={styles.code}>
        <CodeInput
          value={code}
          onChange={(value) => {
            setCode(value);
            setError(null);
          }}
          length={INVITE_CODE_LENGTH}
          accessibilityLabel="Invite code"
          invalid={error != null}
          editable={!joining}
          autoFocus
          onSubmit={() => void join()}
          testID="join-code"
        />
        {error ? (
          <Text variant="caption" color="signalLoss" accessibilityRole="alert" accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : null}
      </View>
      <Button block disabled={!complete} loading={joining} onPress={() => void join()} testID="join-pod">
        Join
      </Button>
    </View>
  );
}

/** Start a pod: its name, then Start. The new pod becomes the current one. */
export function StartPodSheet({ open, onClose }: PodSheetProps) {
  return (
    <Sheet open={open} onClose={onClose} title="Start a pod" testID="start-pod-sheet">
      {open ? <StartPodForm onStarted={onClose} /> : null}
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
  // The design: the code 6 under the title and 18 over Join; the name field 18 over Start
  form: { gap: 18, paddingTop: 6, paddingBottom: space[2] },
  code: { gap: 6 },
}));
