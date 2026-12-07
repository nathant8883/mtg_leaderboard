import { useState, type FormEvent } from 'react';

import { podApi, type Player } from '../../services/api';
import { Button, Segmented, Sheet, showToast, TextField } from '../../ui';
import { apiDetail } from '../home/apiDetail';
import { holdFocus } from './holdFocus';
import PlayerAutocomplete from '../PlayerAutocomplete';

type Method = 'player' | 'email';

const METHODS: { value: Method; label: string }[] = [
  { value: 'player', label: 'Player' },
  { value: 'email', label: 'Email' },
];

export interface PodInviteSheetProps {
  open: boolean;
  podId: string;
  onClose: () => void;
}

/** Invites someone to the pod: a player found by name, or an email address. Admins only. */
export function PodInviteSheet({ open, podId, onClose }: PodInviteSheetProps) {
  const [method, setMethod] = useState<Method>('player');
  const [player, setPlayer] = useState<Player | null>(null);
  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);
  // A new search field after each invite
  const [round, setRound] = useState(0);

  const ready = method === 'player' ? player != null : email.trim().length > 0;

  const send = async (event: FormEvent) => {
    event.preventDefault();
    if (!ready || sending) return;
    const release = holdFocus(event.currentTarget as Element);
    try {
      setSending(true);
      if (method === 'player' && player) {
        await podApi.invite(podId, undefined, player.id);
        showToast(`Invite sent to ${player.name}`);
        setPlayer(null);
        setRound((n) => n + 1);
      } else {
        await podApi.invite(podId, email.trim());
        showToast(`Invite sent to ${email.trim()}`);
        setEmail('');
      }
    } catch (error) {
      console.error('Error inviting:', error);
      showToast(apiDetail(error) ?? "Couldn't send the invite");
    } finally {
      setSending(false);
      release();
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title="Invite">
      <form className="home-form" onSubmit={send} noValidate>
        <Segmented options={METHODS} value={method} onChange={setMethod} label="Invite by" />
        {method === 'player' ? (
          <PlayerAutocomplete key={round} onSelect={setPlayer} disabled={sending} />
        ) : (
          <TextField
            label="Email"
            type="email"
            inputMode="email"
            autoComplete="off"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            disabled={sending}
          />
        )}
        <Button type="submit" block disabled={!ready || sending}>
          Send invite
        </Button>
      </form>
    </Sheet>
  );
}
