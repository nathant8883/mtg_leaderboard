import { useState, type FormEvent } from 'react';

import type { Player } from '../services/api';
import { Button, Sheet, TextField } from '../ui';

interface PlayerFormProps {
  onSubmit: (player: Omit<Player, 'id' | 'created_at'>) => Promise<void>;
  onCancel: () => void;
  initialData?: Player;
  isEdit?: boolean;
}

/** Admin: a player's name and the letter that stands for them. */
function PlayerForm({ onSubmit, onCancel, initialData, isEdit = false }: PlayerFormProps) {
  const [name, setName] = useState(initialData?.name || '');
  const [avatar, setAvatar] = useState(initialData?.avatar || '');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [nameError, setNameError] = useState('');
  const [error, setError] = useState('');

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) {
      setNameError('Name the player');
      return;
    }
    setNameError('');
    setError('');
    setIsSubmitting(true);
    try {
      await onSubmit({ name: name.trim(), avatar: avatar.trim() || undefined, deck_ids: initialData?.deck_ids || [] });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the player');
      setIsSubmitting(false);
    }
  };

  return (
    <Sheet open onClose={onCancel} title={isEdit ? 'Edit player' : 'Add player'}>
      <form onSubmit={submit} noValidate>
        <TextField
          fieldClassName="mt-2"
          label="Name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          error={nameError || undefined}
          disabled={isSubmitting}
          autoComplete="off"
          data-autofocus
        />
        <TextField
          fieldClassName="mt-3.5"
          label="Avatar"
          value={avatar}
          onChange={(event) => setAvatar(event.target.value)}
          maxLength={2}
          disabled={isSubmitting}
          autoComplete="off"
        />
        {error && (
          <p className="mt-3.5 type-body-s text-signal-loss" role="alert">
            {error}
          </p>
        )}
        <Button type="submit" block className="mt-5" disabled={isSubmitting}>
          {isEdit ? 'Save' : 'Add player'}
        </Button>
      </form>
    </Sheet>
  );
}

export default PlayerForm;
