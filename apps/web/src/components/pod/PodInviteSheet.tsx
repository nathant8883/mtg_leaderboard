import { useEffect, useState } from 'react';

import { playerApi, podApi, type Player } from '../../services/api';
import { Avatar, avatarSrc, Button, EmptyState, Icon, Input, Row, Sheet, showToast, Spinner } from '../../ui';
import { apiDetail } from '../home/apiDetail';
import { PodCode } from './PodCode';

const isEmail = (text: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text);

export interface PodInviteSheetProps {
  open: boolean;
  podId: string;
  podName: string;
  /** Who is in the pod already: not offered. */
  memberIds: readonly string[];
  onClose: () => void;
}

/** Invites someone to the pod: a player found by name, or an email address, typed in the same box. */
export function PodInviteSheet({ open, podId, podName, memberIds, onClose }: PodInviteSheetProps) {
  return (
    <Sheet open={open} onClose={onClose} title="Invite">
      <Invite podId={podId} memberIds={memberIds} />
      <PodCode podId={podId} podName={podName} className="mt-4" />
    </Sheet>
  );
}

function Invite({ podId, memberIds }: { podId: string; memberIds: readonly string[] }) {
  const [text, setText] = useState('');
  const [found, setFound] = useState<{ query: string; players: Player[] } | null>(null);
  const [sending, setSending] = useState<string | null>(null);
  const [sent, setSent] = useState<readonly string[]>([]);

  const query = text.trim();
  const email = isEmail(query) ? query : null;
  const searching = query.length >= 2 && !email;

  // A moment after the typing stops, from the second letter on
  useEffect(() => {
    if (!searching) return;
    let stale = false;
    const timer = setTimeout(() => {
      playerApi
        .search(query)
        .catch((error) => {
          console.error('Error searching players:', error);
          return [];
        })
        .then((players) => {
          if (!stale) setFound({ query, players });
        });
    }, 300);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [query, searching]);

  const invite = async (key: string, name: string, work: () => Promise<unknown>) => {
    try {
      setSending(key);
      await work();
      setSent((now) => [...now, key]);
      showToast(`Invite sent to ${name}`);
    } catch (error) {
      console.error('Error inviting:', error);
      showToast(apiDetail(error) ?? "Couldn't send the invite");
    } finally {
      setSending(null);
    }
  };

  const button = (key: string, name: string, work: () => Promise<unknown>) => {
    const done = sent.includes(key);
    return (
      <Button
        size="s"
        variant={done ? 'secondary' : 'primary'}
        icon={done ? 'check' : undefined}
        disabled={done || sending != null}
        aria-label={done ? `${name} invited` : `Invite ${name}`}
        onClick={() => invite(key, name, work)}
      >
        {done ? 'Invited' : 'Invite'}
      </Button>
    );
  };

  // The last answer stays while the next is on its way
  const players = searching && found ? found.players.filter((player) => player.id && !memberIds.includes(player.id)) : [];

  return (
    <>
      <Input
        className="mt-3.5"
        icon="search"
        type="search"
        inputMode="email"
        placeholder="Name or email"
        aria-label="Name or email"
        value={text}
        onChange={(event) => setText(event.target.value)}
        autoComplete="off"
        autoCapitalize="none"
        data-autofocus
      />
      <div className="mt-2.5">
        {email ? (
          <Row
            flush
            leading={
              <Avatar name={email} decorative>
                <Icon name="plus" size={20} />
              </Avatar>
            }
            title={email}
            actions={button(email, email, () => podApi.invite(podId, email))}
          />
        ) : null}
        {players.map((player) => (
          <Row
            key={player.id}
            flush
            leading={<Avatar name={player.name} src={avatarSrc(player.custom_avatar, player.picture)} decorative />}
            title={player.name}
            actions={button(player.id!, player.name, () => podApi.invite(podId, undefined, player.id))}
          />
        ))}
        {searching && !found ? <Spinner /> : null}
        {searching && found?.query === query && players.length === 0 ? <EmptyState icon="users" title="No players found" /> : null}
      </div>
    </>
  );
}
