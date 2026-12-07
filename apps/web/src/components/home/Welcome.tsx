import { formatInviteCode } from '@podpal/core';
import { useEffect, useRef, useState, type FormEvent } from 'react';

import { usePod } from '../../contexts/PodContext';
import { routes } from '../../routes';
import { podApi } from '../../services/api';
import { Button, Group, IconButton, Input, showToast } from '../../ui';
import { CreatePodModal } from '../CreatePodModal';
import { apiDetail, apiStatus } from './apiDetail';
import { PodInviteRows } from './PodsSheet';
import { useEnterPod } from './useEnterPod';

/**
 * Home for a signed-in player with no pod: the knot, Start a pod, the invite code field and
 * Quick game. The screen has neither header nor tab bar, so it also carries any invites
 * waiting and the way to settings (where signing out is).
 */
export function Welcome() {
  const { userPods, pendingInvites } = usePod();
  const enterPod = useEnterPod();
  const [creating, setCreating] = useState(false);
  const [code, setCode] = useState('');
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const field = useRef<HTMLInputElement>(null);

  // In a pod already but with none current (a first invite accepted elsewhere): go into it
  const entered = useRef<string | null>(null);
  const first = userPods[0]?.id ?? null;
  useEffect(() => {
    if (!first || entered.current === first) return;
    entered.current = first;
    enterPod(first).catch((err) => console.error('Error entering pod:', err));
  }, [first, enterPod]);

  const join = async (event: FormEvent) => {
    event.preventDefault();
    if (!code.trim() || joining) return;
    try {
      setJoining(true);
      setError(null);
      const joined = await podApi.joinWithCode(code);
      showToast(`Joined ${joined.pod_name}`);
      await enterPod(joined.pod_id);
    } catch (err) {
      console.error('Error joining with code:', err);
      setError(apiStatus(err) === 404 ? 'No pod has this code' : (apiDetail(err) ?? "Couldn't join"));
      setJoining(false);
      // The field was disabled while joining, which dropped the focus it had
      requestAnimationFrame(() => field.current?.focus());
    }
  };

  return (
    <div className="home-welcome">
      <IconButton className="home-welcome__settings" icon="sliders" label="Settings" variant="plain" to={routes.settings()} />
      <div className="home-welcome__top">
        <img className="home-welcome__knot" src="/logo.png" alt="PodPal" />
      </div>

      <div className="home-welcome__actions">
        {pendingInvites.length > 0 ? (
          <Group>
            <PodInviteRows invites={pendingInvites} onJoined={(podId) => enterPod(podId).catch((err) => console.error('Error entering pod:', err))} />
          </Group>
        ) : null}

        <Button icon="plus" block onClick={() => setCreating(true)}>
          Start a pod
        </Button>

        <form className="home-welcome__code" onSubmit={join} noValidate>
          <Input
            ref={field}
            className="h-[52px] tracking-[0.06em] tabular-nums"
            aria-label="Invite code"
            aria-describedby={error ? 'home-welcome-error' : undefined}
            placeholder="Invite code"
            value={code}
            onChange={(event) => {
              setCode(formatInviteCode(event.target.value));
              setError(null);
            }}
            invalid={error != null}
            disabled={joining}
            autoCapitalize="characters"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="go"
            trailing={
              <IconButton
                type="submit"
                icon="arrow"
                label="Join"
                variant="plain"
                size="s"
                iconSize={20}
                className={code ? '-mr-1.5' : '-mr-1.5 text-text-tertiary'}
                disabled={joining}
              />
            }
          />
          {error ? (
            <span id="home-welcome-error" className="home-welcome__error" role="alert">
              {error}
            </span>
          ) : null}
        </form>

        <Button variant="ghost" icon="play" block to={routes.quickPlay()}>
          Quick game
        </Button>
      </div>

      {creating && <CreatePodModal onClose={() => setCreating(false)} />}
    </div>
  );
}
