import { useState, type FormEvent } from 'react';

import { podApi } from '../../services/api';
import { Button, Sheet, showToast, TextField } from '../../ui';
import { apiDetail } from './apiDetail';
import { useEnterPod } from './useEnterPod';

export interface StartPodSheetProps {
  open: boolean;
  onClose: () => void;
  /** The pod is started and is the current one. Called after `onClose`. */
  onStarted?: () => void;
  /** Back closes it. Default true; false when `onStarted` goes somewhere else. */
  closeOnBack?: boolean;
}

/** Start a pod: its name, then Start. The new pod becomes the current one. */
export function StartPodSheet({ open, onClose, onStarted, closeOnBack }: StartPodSheetProps) {
  return (
    <Sheet open={open} onClose={onClose} title="Start a pod" closeOnBack={closeOnBack}>
      {open ? (
        <StartPodForm
          onStarted={() => {
            onClose();
            onStarted?.();
          }}
        />
      ) : null}
    </Sheet>
  );
}

function StartPodForm({ onStarted }: { onStarted: () => void }) {
  const enterPod = useEnterPod();
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const start = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    const invalid = trimmed ? null : 'Pod name is required';
    setError(invalid);
    if (invalid || saving) return;
    try {
      setSaving(true);
      // Straight to the API, then into the pod once the list holds it (as CreatePodModal does)
      const pod = await podApi.create(trimmed);
      if (pod.id) await enterPod(pod.id);
      showToast('Pod created');
      onStarted();
    } catch (problem) {
      console.error('Error creating pod:', problem);
      showToast(apiDetail(problem) ?? "Couldn't create the pod");
      setSaving(false);
    }
  };

  return (
    <form className="home-podform" onSubmit={start} noValidate>
      <TextField
        label="Name"
        value={name}
        onChange={(event) => {
          setName(event.target.value);
          setError(null);
        }}
        error={error ?? undefined}
        maxLength={50}
        disabled={saving}
        autoCapitalize="words"
        enterKeyHint="go"
        data-autofocus
      />
      <Button type="submit" block disabled={saving}>
        Start
      </Button>
    </form>
  );
}
