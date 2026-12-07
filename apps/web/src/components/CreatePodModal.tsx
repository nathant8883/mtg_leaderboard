import { useId, useState, type FormEvent } from 'react';

import { podApi, type Pod } from '../services/api';
import { Button, Field, Sheet, showToast, TextField } from '../ui';
import { apiDetail } from './home/apiDetail';
import { useEnterPod } from './home/useEnterPod';
import { holdFocus } from './pod/holdFocus';
import { PodPictureField } from './pod/PodPictureField';

interface CreatePodModalProps {
  onClose: () => void;
  /** Takes over saving (the admin panel). Without it the pod is created for the signed-in player, who lands in it. */
  onSubmit?: (name: string, description?: string, customImage?: string) => Promise<void>;
  /** Edit this pod instead of starting a new one. */
  initialData?: Pod;
}

/** New pod: its name, a description and a picture, in a sheet. */
export function CreatePodModal({ onClose, onSubmit, initialData }: CreatePodModalProps) {
  const enterPod = useEnterPod();
  const descriptionId = useId();
  const [name, setName] = useState(initialData?.name ?? '');
  const [description, setDescription] = useState(initialData?.description ?? '');
  const [picture, setPicture] = useState(initialData?.custom_image ?? '');
  const [saving, setSaving] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || saving) return;
    const release = holdFocus(event.currentTarget as Element);
    try {
      setSaving(true);
      if (onSubmit) {
        await onSubmit(trimmed, description.trim() || undefined, picture || undefined);
      } else {
        // Straight to the API, then into the pod once the list holds it: the pod context's own
        // createPod switches before its list has the new pod, which leaves the old one on screen
        const pod = await podApi.create(trimmed, description.trim() || undefined);
        if (pod.id) {
          // Creating takes a name and a description; the picture is set on the new pod
          if (picture) await podApi.update(pod.id, undefined, undefined, picture);
          // The sheet stays until the new pod is the one on screen
          await enterPod(pod.id);
        }
      }
      showToast(initialData ? 'Pod updated' : 'Pod created');
      onClose();
    } catch (error) {
      console.error('Error saving pod:', error);
      showToast(apiDetail(error) ?? (initialData ? "Couldn't update the pod" : "Couldn't create the pod"));
    } finally {
      setSaving(false);
      release();
    }
  };

  return (
    <Sheet open onClose={onClose} title={initialData ? 'Edit pod' : 'New pod'}>
      <form className="home-form" onSubmit={submit}>
        <TextField label="Pod name" value={name} onChange={(event) => setName(event.target.value)} maxLength={50} disabled={saving} data-autofocus />
        <Field label="Description" htmlFor={descriptionId}>
          <textarea
            id={descriptionId}
            className="home-textarea"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            maxLength={200}
            rows={3}
            disabled={saving}
          />
        </Field>
        <PodPictureField name={name} value={picture} onChange={setPicture} disabled={saving} />
        <Button type="submit" block disabled={saving || !name.trim()}>
          {initialData ? 'Save' : 'Create pod'}
        </Button>
      </form>
    </Sheet>
  );
}
