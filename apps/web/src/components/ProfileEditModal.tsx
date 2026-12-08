import { isAxiosError } from 'axios';
import { useRef, useState, type ChangeEvent, type FormEvent, type KeyboardEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { useAuth } from '../contexts/AuthContext';
import { routes } from '../routes';
import { accountApi, playerApi } from '../services/api';
import { Avatar, Button, Group, IconButton, Input, Row, Section, Sheet, TextField, useConfirm } from '../ui';
import { shrinkImage } from '../utils/shrinkImage';

const MAX_KILL_MESSAGES = 5;
const MAX_MESSAGE_LENGTH = 50;
const IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp'];
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

interface ProfileEditModalProps {
  currentName: string;
  currentPicture?: string;
  currentCustomAvatar?: string;
  currentKillMessages?: string[];
  onClose: () => void;
  onSuccess: () => void;
}

function detailOf(err: unknown, fallback: string): string {
  const detail = isAxiosError(err) ? err.response?.data?.detail : null;
  return typeof detail === 'string' ? detail : fallback;
}

/** Your name, your photo, your knockout messages, and your account's data and deletion. */
function ProfileEditModal({ currentName, currentPicture, currentCustomAvatar, currentKillMessages, onClose, onSuccess }: ProfileEditModalProps) {
  const navigate = useNavigate();
  const { logout } = useAuth();
  const { confirm, sheet: confirmSheet } = useConfirm();
  const [name, setName] = useState(currentName);
  // null leaves the photo as it is; an empty string removes it
  const [customAvatar, setCustomAvatar] = useState<string | null>(currentCustomAvatar || null);
  const [preview, setPreview] = useState<string | null>(currentCustomAvatar || null);
  const [killMessages, setKillMessages] = useState<string[]>(currentKillMessages || []);
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const validateName = (value: string): boolean => {
    if (!value || value.trim().length < 3) {
      setNameError('At least 3 characters');
      return false;
    }
    if (value.length > 50) {
      setNameError('Under 50 characters');
      return false;
    }
    setNameError(null);
    return true;
  };

  const pickPhoto = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!IMAGE_TYPES.includes(file.type)) {
      setError('JPG, PNG, GIF or WebP only');
      return;
    }
    setError(null);
    void shrinkImage(file).then((data) => {
      if (data) {
        setCustomAvatar(data);
        setPreview(data);
        return;
      }
      // A file the browser can't draw is sent as it is, as before
      if (file.size > MAX_IMAGE_BYTES) {
        setError('Under 2MB only');
        return;
      }
      const reader = new FileReader();
      reader.onload = (loaded) => {
        const original = loaded.target?.result as string;
        setCustomAvatar(original);
        setPreview(original);
      };
      reader.onerror = () => setError('Could not read the photo');
      reader.readAsDataURL(file);
    });
  };

  const removePhoto = () => {
    setCustomAvatar('');
    setPreview(null);
    if (fileInput.current) fileInput.current.value = '';
  };

  const addMessage = () => {
    const trimmed = newMessage.trim();
    if (!trimmed || killMessages.length >= MAX_KILL_MESSAGES || trimmed.length > MAX_MESSAGE_LENGTH) return;
    setKillMessages([...killMessages, trimmed]);
    setNewMessage('');
  };

  const onMessageKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      addMessage();
    }
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!validateName(name)) return;
    setLoading(true);
    setError(null);
    try {
      await playerApi.updateProfile(name.trim(), customAvatar, killMessages);
      onSuccess();
      onClose();
    } catch (err) {
      console.error('Error updating profile:', err);
      setError(detailOf(err, 'Could not save your profile'));
    } finally {
      setLoading(false);
    }
  };

  const exportData = async () => {
    setError(null);
    try {
      const data = await accountApi.export();
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'podpal-data.json';
      link.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Error exporting data:', err);
      setError(detailOf(err, 'Could not export your data'));
    }
  };

  const deleteAccount = async () => {
    if (!(await confirm({ title: 'Delete your account?', action: 'Delete' }))) return;
    setLoading(true);
    setError(null);
    try {
      await accountApi.delete();
      logout();
      navigate(routes.login(), { replace: true });
    } catch (err) {
      console.error('Error deleting account:', err);
      setError(detailOf(err, 'Could not delete your account'));
      setLoading(false);
    }
  };

  const hasOwnPhoto = Boolean(preview);

  return (
    <Sheet open onClose={onClose} title="Edit profile">
      <form onSubmit={save} noValidate>
        <div className="mt-2 flex items-center gap-4">
          <Avatar name={name} src={preview || currentPicture} size="l" decorative />
          <div className="flex flex-wrap gap-2">
            <input ref={fileInput} type="file" accept={IMAGE_TYPES.join(',')} onChange={pickPhoto} hidden />
            <Button variant="secondary" size="s" onClick={() => fileInput.current?.click()} disabled={loading}>
              {hasOwnPhoto ? 'Change photo' : 'Upload photo'}
            </Button>
            {hasOwnPhoto && (
              <Button variant="danger" size="s" onClick={removePhoto} disabled={loading}>
                Remove
              </Button>
            )}
          </div>
        </div>

        <TextField
          fieldClassName="mt-5"
          label="Name"
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            validateName(event.target.value);
          }}
          error={nameError ?? undefined}
          minLength={3}
          maxLength={50}
          required
          autoComplete="off"
        />

        <Section title="Knockout messages" aside={`${killMessages.length} of ${MAX_KILL_MESSAGES}`} className="mt-6">
          {killMessages.length > 0 && (
            <Group className="mb-2">
              {killMessages.map((message, index) => (
                <Row
                  key={`${message}-${index}`}
                  plain
                  className="min-h-12 py-1 pr-2"
                  title={message}
                  trailing={
                    <IconButton
                      icon="bin"
                      label={`Remove ${message}`}
                      variant="plain"
                      size="s"
                      onClick={() => setKillMessages(killMessages.filter((_, at) => at !== index))}
                      disabled={loading}
                    />
                  }
                />
              ))}
            </Group>
          )}
          {killMessages.length < MAX_KILL_MESSAGES && (
            <Input
              aria-label="New knockout message"
              placeholder="New message"
              value={newMessage}
              onChange={(event) => setNewMessage(event.target.value.slice(0, MAX_MESSAGE_LENGTH))}
              onKeyDown={onMessageKey}
              maxLength={MAX_MESSAGE_LENGTH}
              disabled={loading}
              autoComplete="off"
              trailing={<IconButton icon="plus" label="Add message" variant="plain" size="s" onClick={addMessage} disabled={loading || !newMessage.trim()} />}
            />
          )}
        </Section>

        {error && (
          <p className="mt-4 type-body-s text-signal-loss" role="alert">
            {error}
          </p>
        )}

        <Button type="submit" block className="mt-6" disabled={loading || Boolean(nameError)}>
          Save
        </Button>

        <div className="mt-3 flex gap-3">
          <Button variant="secondary" block onClick={exportData} disabled={loading}>
            Export data
          </Button>
          <Button variant="danger" block onClick={deleteAccount} disabled={loading}>
            Delete account
          </Button>
        </div>
      </form>
      {confirmSheet}
    </Sheet>
  );
}

export default ProfileEditModal;
