import { canChangeMember, type PodAccess } from '@podpal/core';
import { useState, type FormEvent } from 'react';

import { apiDetail } from '../../components/home/apiDetail';
import { SavedField } from '../../components/pod/SavedField';
import { useAuth } from '../../contexts/AuthContext';
import { routes } from '../../routes';
import { playerApi, podApi, type AdminPlayer, type PodMember } from '../../services/api';
import { hold, memberHeldKey } from '../../services/held';
import { Avatar, avatarSrc, Button, Group, Icon, Row, Sheet, showToast, Switch, TextField } from '../../ui';
import { useAdmin } from './adminStore';
import { PhotoField, PodAvatar } from './parts';

/** The pod whose page the sheet is on. */
export interface SheetPod {
  id: string;
  access: PodAccess;
  /** The player's place in it. A guest has none. */
  member?: PodMember;
  /** Changes the members as they are on screen. */
  setMembers: (change: (now: PodMember[]) => PodMember[]) => void;
}

export interface PlayerSheetProps {
  open: boolean;
  /** The player to change, or to look at when I may not; null adds one. */
  player: AdminPlayer | null;
  /** On a pod's page: the Admin switch and Remove from pod. */
  pod?: SheetPod;
  onClose: () => void;
  /** Decks was pressed: show this player's decks. */
  onDecks: (player: AdminPlayer) => void;
}

/** A player in a sheet: who they are in the pod, the way to their profile, decks and pods, and out. Every change is saved as it is made. */
export function PlayerSheet({ open, player, pod, onClose, onDecks }: PlayerSheetProps) {
  // Each opening starts afresh; while it slides away it keeps the player it was opened on
  const [opening, setOpening] = useState(0);
  const [wasOpen, setWasOpen] = useState(open);
  const [held, setHeld] = useState({ player, pod });
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setOpening((count) => count + 1);
    else setHeld({ player: held.player, pod: held.pod });
  }
  if (open && (held.player !== player || held.pod !== pod)) setHeld({ player, pod });
  const shown = open ? { player, pod } : held;
  const key = `${shown.player?.id ?? 'new'}:${opening}`;

  return (
    <Sheet open={open} onClose={onClose} label={shown.player?.name ?? 'New player'}>
      {shown.player ? (
        <PlayerDetails key={key} player={shown.player} pod={shown.pod} onClose={onClose} onDecks={onDecks} />
      ) : (
        <NewPlayer key={key} onClose={onClose} />
      )}
    </Sheet>
  );
}

function PlayerDetails({ player, pod, onClose, onDecks }: { player: AdminPlayer; pod?: SheetPod; onClose: () => void; onDecks: (player: AdminPlayer) => void }) {
  const { data, patch, reload, remove } = useAdmin();
  const { currentPlayer } = useAuth();
  const site = Boolean(currentPlayer?.is_superuser);
  const [pickingPod, setPickingPod] = useState(false);
  const [changing, setChanging] = useState(false);
  const id = player.id!;

  const member = pod?.member;
  const canChange = pod != null && canChangeMember(member, currentPlayer, pod.access);
  const pods = (data.pods ?? []).filter((one) => one.id && player.pod_ids.includes(one.id));
  const deckCount = (data.decks ?? []).filter((deck) => deck.player_id === id).length;

  const save = async (changes: { name?: string; custom_avatar?: string }): Promise<boolean> => {
    try {
      await playerApi.update(id, { name: player.name, ...changes });
      patch((now) => ({
        ...now,
        players: now.players?.map((one) => (one.id === id ? { ...one, ...changes, ...(changes.custom_avatar === '' ? { custom_avatar: undefined } : {}) } : one)),
      }));
      pod?.setMembers((now) =>
        now.map((one) =>
          one.player_id === id
            ? { ...one, player_name: changes.name ?? one.player_name, custom_avatar: changes.custom_avatar !== undefined ? changes.custom_avatar || undefined : one.custom_avatar }
            : one,
        ),
      );
      return true;
    } catch (error) {
      console.error('Error saving player:', error);
      showToast(apiDetail(error) ?? "Couldn't save the player");
      return false;
    }
  };

  const setAdmin = async (on: boolean) => {
    if (!pod) return;
    const show = (admin: boolean) => pod.setMembers((now) => now.map((one) => (one.player_id === id ? { ...one, is_admin: admin } : one)));
    setChanging(true);
    show(on);
    try {
      await (on ? podApi.promoteToAdmin(pod.id, id) : podApi.demoteFromAdmin(pod.id, id));
    } catch (error) {
      console.error('Error changing member:', error);
      show(!on);
      showToast(apiDetail(error) ?? "Couldn't change them");
    } finally {
      setChanging(false);
    }
  };

  const removeFromPod = () => {
    if (!pod) return;
    onClose();
    hold(memberHeldKey(pod.id, id), {
      message: `${player.name} removed`,
      failed: "Couldn't remove them",
      run: () => podApi.removeMember(pod.id, id),
      after: () => {
        pod.setMembers((now) => now.filter((one) => one.player_id !== id));
        reload(['pods', 'players', 'members']);
      },
    });
  };

  const own = player.custom_avatar ?? '';
  const src = own || avatarSrc(null, player.picture);

  return (
    <>
      {player.can_edit ? (
        <div className="admin-identity">
          <PhotoField name={player.name} src={src} removable={Boolean(own)} onPick={(photo) => void save({ custom_avatar: photo })} onRemove={() => void save({ custom_avatar: '' })} />
          <SavedField fieldClassName="admin-identity__name" label="Name" value={player.name} required onSave={(name) => save({ name })} autoComplete="off" />
        </div>
      ) : (
        <div className="admin-identity">
          <Avatar name={player.name} src={src} size="l" decorative />
          <h2 className="admin-identity__name min-w-0 truncate type-display-m">{player.name}</h2>
        </div>
      )}

      <Group className="admin-sheet-group mt-4">
        {canChange && member ? (
          <Row className="admin-setting" leading={<Icon name="crown" size={20} className="admin-lead" />}>
            <Switch label="Admin" checked={member.is_admin} onChange={(on) => void setAdmin(on)} disabled={changing} className="admin-switch" />
          </Row>
        ) : null}
        {player.is_guest ? null : (
          <Row className="admin-setting" leading={<Icon name="profile" size={20} className="admin-lead" />} title="Profile" chevron to={routes.player(id)} />
        )}
        <Row className="admin-setting" leading={<Icon name="deck" size={20} className="admin-lead" />} title="Decks" value={deckCount} chevron onClick={() => onDecks(player)} />
        {site || !pod ? (
          <Row
            className="admin-setting"
            leading={<Icon name="users" size={20} className="admin-lead" />}
            title="Pods"
            value={pods.length}
            chevron={pods.length > 0}
            to={pods.length === 1 ? routes.pod(pods[0].id) : undefined}
            onClick={pods.length > 1 ? () => setPickingPod(true) : undefined}
          />
        ) : null}
      </Group>

      {canChange || site ? (
        <Group className="admin-sheet-group mt-4">
          {canChange ? <Row className="admin-out" title="Remove from pod" onClick={removeFromPod} /> : null}
          {site ? (
            <Row
              className="admin-out"
              title="Delete player"
              onClick={() => {
                onClose();
                remove('player', id, () => playerApi.delete(id));
              }}
            />
          ) : null}
        </Group>
      ) : null}

      <Sheet open={pickingPod} onClose={() => setPickingPod(false)} title="Pods">
        {pods.map((one) => (
          <Row key={one.id} flush leading={<PodAvatar name={one.name} src={one.custom_image} size="s" />} title={one.name} chevron to={routes.pod(one.id)} />
        ))}
      </Sheet>
    </>
  );
}

/** A player with no account yet, added by a site admin. */
function NewPlayer({ onClose }: { onClose: () => void }) {
  const { patch } = useAdmin();
  const [name, setName] = useState('');
  const [photo, setPhoto] = useState('');
  const [saving, setSaving] = useState(false);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || saving) return;
    setSaving(true);
    try {
      const made = await playerApi.create({ name: trimmed });
      if (made.id && photo) await playerApi.update(made.id, { name: trimmed, custom_avatar: photo });
      const saved: AdminPlayer = { ...made, is_guest: false, pod_ids: [], can_edit: true, ...(photo ? { custom_avatar: photo } : {}) };
      patch((now) => ({ ...now, players: [...(now.players ?? []), saved] }));
      showToast('Player added');
      onClose();
    } catch (error) {
      console.error('Error adding player:', error);
      showToast(apiDetail(error) ?? "Couldn't save the player");
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} noValidate>
      <div className="admin-sheet-head">
        <h2 className="admin-sheet-head__title">New player</h2>
        <Button type="submit" size="s" disabled={saving || !name.trim()}>
          Save
        </Button>
      </div>
      <div className="admin-identity">
        <PhotoField name={name} src={photo || null} removable={Boolean(photo)} onPick={setPhoto} onRemove={() => setPhoto('')} disabled={saving} />
        <TextField fieldClassName="admin-identity__name" label="Name" value={name} onChange={(event) => setName(event.target.value)} disabled={saving} autoComplete="off" data-autofocus />
      </div>
    </form>
  );
}
