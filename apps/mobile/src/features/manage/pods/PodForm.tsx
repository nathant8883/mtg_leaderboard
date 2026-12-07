/** A pod's form fields, the New pod form, and that form in a sheet. */
import { useState } from 'react';
import { View } from 'react-native';

import { apiErrorMessage } from '@/features/manage/apiError';
import { pickPodImage } from '@/features/manage/pickImage';
import { useCreatePod, useUpdatePod } from '@/features/manage/pods/podMutations';
import { podNameError } from '@/features/manage/validation';
import { makeStyles } from '@/theme';
import { Avatar, Button, Sheet, showToast, TextField } from '@/ui';

export interface PodPictureFieldProps {
  /** The pod's name, for the initial shown when it has no picture. */
  name: string;
  /** The picture as it stands: an address or a data URI; empty for none. */
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}

/** A pod's picture in a form: what it is now, and buttons to choose another or take it away. */
export function PodPictureField({ name, value, onChange, disabled }: PodPictureFieldProps) {
  const styles = useStyles();
  const [picking, setPicking] = useState(false);

  const choose = async () => {
    setPicking(true);
    try {
      const picked = await pickPodImage();
      if (picked) onChange(picked);
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Couldn't load that photo");
    } finally {
      setPicking(false);
    }
  };

  return (
    <View style={styles.picture}>
      <Avatar name={name || 'Pod'} src={value || null} size={64} decorative />
      <View style={styles.pictureButtons}>
        <Button variant="secondary" size="s" disabled={disabled || picking} onPress={() => void choose()}>
          {value ? 'Change picture' : 'Add picture'}
        </Button>
        {value ? (
          <Button variant="ghost" size="s" disabled={disabled} onPress={() => onChange('')}>
            Remove
          </Button>
        ) : null}
      </View>
    </View>
  );
}

export interface PodFieldsProps {
  name: string;
  onName: (value: string) => void;
  description: string;
  onDescription: (value: string) => void;
  error?: string | null;
  disabled?: boolean;
  autoFocus?: boolean;
}

/** Pod name and Description. */
export function PodFields({ name, onName, description, onDescription, error, disabled, autoFocus }: PodFieldsProps) {
  const styles = useStyles();
  return (
    <>
      <TextField label="Pod name" value={name} onChangeText={onName} error={error} editable={!disabled} autoFocus={autoFocus} />
      <TextField
        label="Description"
        value={description}
        onChangeText={onDescription}
        editable={!disabled}
        multiline
        style={styles.area}
        inputStyle={styles.areaText}
      />
    </>
  );
}

export interface NewPodFormProps {
  /** The pod was made and is now the current one. */
  onCreated: () => void;
  autoFocus?: boolean;
}

/** New pod: its name, a description and a picture. The new pod becomes the current one. */
export function NewPodForm({ onCreated, autoFocus }: NewPodFormProps) {
  const styles = useStyles();
  const create = useCreatePod();
  const update = useUpdatePod();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [picture, setPicture] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    const invalid = podNameError(name);
    setError(invalid);
    if (invalid || saving) return;
    setSaving(true);
    try {
      const pod = await create.mutateAsync({ query: { name: name.trim(), description: description.trim() || undefined } });
      // Creating takes a name and a description; the picture is set on the new pod
      if (picture && pod?.id) {
        try {
          await update.mutateAsync({ path: { pod_id: pod.id }, body: { custom_image: picture } });
        } catch (problem) {
          showToast(apiErrorMessage(problem, "Couldn't save the picture"));
        }
      }
      showToast('Pod created');
      onCreated();
    } catch (problem) {
      showToast(apiErrorMessage(problem, "Couldn't create the pod"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.form}>
      <PodFields
        name={name}
        onName={(value) => {
          setName(value);
          setError(null);
        }}
        description={description}
        onDescription={setDescription}
        error={error}
        disabled={saving}
        autoFocus={autoFocus}
      />
      <PodPictureField name={name} value={picture} onChange={setPicture} disabled={saving} />
      <Button block loading={saving} onPress={() => void submit()} testID="pod-create">
        Create pod
      </Button>
    </View>
  );
}

export interface NewPodSheetProps {
  open: boolean;
  onClose: () => void;
  /** After the pod is made. Default: the sheet closes. */
  onCreated?: () => void;
}

export function NewPodSheet({ open, onClose, onCreated }: NewPodSheetProps) {
  return (
    <Sheet open={open} onClose={onClose} title="New pod" testID="new-pod-sheet">
      {open ? <NewPodForm onCreated={onCreated ?? onClose} /> : null}
    </Sheet>
  );
}

const useStyles = makeStyles(({ space }) => ({
  form: { gap: space[4], paddingTop: space[2], paddingBottom: space[4] },
  picture: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  pictureButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2], flexShrink: 1 },
  area: { height: 88, alignItems: 'flex-start', paddingVertical: space[3] },
  areaText: { textAlignVertical: 'top' },
}));
