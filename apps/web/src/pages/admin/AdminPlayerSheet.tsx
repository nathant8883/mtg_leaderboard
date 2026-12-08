import { useState, type FormEvent } from 'react';

import { apiDetail } from '../../components/home/apiDetail';
import { routes } from '../../routes';
import { playerApi, type Player } from '../../services/api';
import { avatarSrc, Button, Group, Icon, Row, Sheet, showToast, TextField } from '../../ui';
import { useAdmin } from './adminStore';
import { PhotoField, PodAvatar } from './parts';

export interface AdminPlayerSheetProps {
  open: boolean;
  /** The player to edit; null adds one. */
  player: Player | null;
  onClose: () => void;
  /** Decks was pressed: show this player's decks. */
  onDecks: (player: Player) => void;
}

/** A player in a sheet: photo, name, their pods and decks, and Delete player. */
export function AdminPlayerSheet({ open, player, onClose, onDecks }: AdminPlayerSheetProps) {
  // Each opening starts afresh; while it slides away it keeps the player it was opened on
  const [opening, setOpening] = useState(0);
  const [wasOpen, setWasOpen] = useState(open);
  const [held, setHeld] = useState(player);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setOpening((count) => count + 1);
      setHeld(player);
    }
  }
  const shown = open ? player : held;

  return (
    <Sheet open={open} onClose={onClose} label={shown ? 'Edit player' : 'New player'}>
      <PlayerFields key={`${shown?.id ?? 'new'}:${opening}`} player={shown} onClose={onClose} onDecks={onDecks} />
    </Sheet>
  );
}

function PlayerFields({ player, onClose, onDecks }: Omit<AdminPlayerSheetProps, 'open'>) {
  const { data, patch, remove } = useAdmin();
  const [name, setName] = useState(player?.name ?? '');
  // null leaves the photo as it is; "" takes it away
  const [photo, setPhoto] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [pickingPod, setPickingPod] = useState(false);

  const own = photo ?? player?.custom_avatar ?? '';
  const src = own || avatarSrc(null, player?.picture);
  const id = player?.id;

  const pods = id ? (data.pods ?? []).filter((pod) => pod.id && data.members?.[pod.id]?.some((member) => member.player_id === id)) : [];
  const deckCount = id ? (data.decks ?? []).filter((deck) => deck.player_id === id).length : 0;

  const save = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || saving) return;
    setSaving(true);
    try {
      let saved: Player;
      if (id) {
        await playerApi.update(id, { name: trimmed, ...(photo !== null ? { custom_avatar: photo } : {}) });
        saved = { ...player!, name: trimmed, ...(photo !== null ? { custom_avatar: photo || undefined } : {}) };
      } else {
        const made = await playerApi.create({ name: trimmed });
        if (made.id && photo) await playerApi.update(made.id, { name: trimmed, custom_avatar: photo });
        saved = { ...made, ...(photo ? { custom_avatar: photo } : {}) };
      }
      patch((now) => ({
        ...now,
        players: id ? now.players?.map((one) => (one.id === id ? saved : one)) : [...(now.players ?? []), saved],
      }));
      showToast(id ? 'Player saved' : 'Player added');
      onClose();
    } catch (error) {
      console.error('Error saving player:', error);
      showToast(apiDetail(error) ?? "Couldn't save the player");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} noValidate>
      <div className="admin-sheet-head">
        <h2 className="admin-sheet-head__title">{player ? 'Edit player' : 'New player'}</h2>
        <Button type="submit" size="s" disabled={saving || !name.trim()}>
          Save
        </Button>
      </div>

      <div className="admin-identity">
        <PhotoField name={name} src={src} removable={Boolean(own)} onPick={setPhoto} onRemove={() => setPhoto('')} disabled={saving} />
        <TextField
          fieldClassName="admin-identity__name"
          label="Name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          disabled={saving}
          autoComplete="off"
          data-autofocus={player ? undefined : true}
        />
      </div>

      {player && (
        <>
          <Group className="admin-sheet-group mt-5">
            <Row
              className="admin-setting"
              leading={<Icon name="users" size={20} className="admin-lead" />}
              title="Pods"
              value={pods.map((pod) => pod.name).join(', ')}
              chevron
              to={pods.length === 1 && pods[0].id ? routes.adminPod(pods[0].id) : undefined}
              onClick={pods.length > 1 ? () => setPickingPod(true) : undefined}
            />
            <Row
              className="admin-setting"
              leading={<Icon name="deck" size={20} className="admin-lead" />}
              title="Decks"
              value={deckCount}
              chevron
              onClick={() => onDecks(player)}
            />
          </Group>
          <button
            type="button"
            className="admin-danger admin-danger--sheet mt-3.5"
            onClick={() => {
              if (!id) return;
              onClose();
              remove('player', id, () => playerApi.delete(id));
            }}
          >
            Delete player
          </button>

          <Sheet open={pickingPod} onClose={() => setPickingPod(false)} title="Pods">
            {pods.map((pod) => (
              <Row
                key={pod.id}
                flush
                leading={<PodAvatar name={pod.name} src={pod.custom_image} size="s" />}
                title={pod.name}
                chevron
                to={pod.id ? routes.adminPod(pod.id) : undefined}
              />
            ))}
          </Sheet>
        </>
      )}
    </form>
  );
}
