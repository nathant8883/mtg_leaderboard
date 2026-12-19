import { formatInviteCode, INVITE_CODE_LENGTH, LEARN_TITLE } from '@podpal/core';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';

import wizard from '../../assets/wizard.webp?inline';
import { routes } from '../../routes';
import { podApi, type PodInvite } from '../../services/api';
import { Button, Icon, IconButton, Input, Knot, showToast } from '../../ui';
import { apiDetail, apiStatus } from './apiDetail';
import { takeInviteFocus } from './inviteFocus';
import { useEnterPod } from './useEnterPod';
import { useInviteAnswer } from './useInviteAnswer';

/** The cards fanned behind the wizard: this many degrees apart, turned about a point under the hand. */
const FAN_STEP = 18;
const FAN_MOST = 4;

const ERROR_ID = 'home-hero-code-error';

export interface EveryoneHeroProps {
  /** Commander art for the fan, most played first. Only the first four are drawn. */
  art: readonly string[];
  invites: readonly PodInvite[];
  onStart: () => void;
}

/**
 * The top of Everyone: the wizard in front of a fan of commander art, "Start your pod", then
 * Start a pod and the invite code field. An invite waiting leads instead, and Start a pod steps down.
 */
export function EveryoneHero({ art, invites, onStart }: EveryoneHeroProps) {
  const enterPod = useEnterPod();
  const invited = invites.length > 0;
  // Join at the end of How PodPal works comes back here, to the invite code
  const [focusCode] = useState(takeInviteFocus);

  return (
    <section className="home-hero" aria-labelledby="home-hero-title">
      <div className="home-hero__stage">
        <HeroFan art={art} />
        <img className="home-hero__wizard" src={wizard} alt="" width={170} height={178} />
      </div>
      <h1 id="home-hero-title" className="home-hero__title">
        Start your pod
      </h1>
      <div className="home-hero__go">
        {invited ? (
          <>
            {invites.map((invite) => (
              <HeroInvite key={invite.id} invite={invite} onJoined={(podId) => enterPod(podId).catch((err) => console.error('Error entering pod:', err))} />
            ))}
            <Button variant="secondary" block icon="plus" onClick={onStart}>
              Start a pod
            </Button>
          </>
        ) : (
          <>
            <Button block icon="plus" iconSize={20} className="h-14 text-[17px]" onClick={onStart}>
              Start a pod
            </Button>
            <CodeField focus={focusCode} />
          </>
        )}
      </div>
    </section>
  );
}

/** Up to four cards of art, fanned evenly about the middle. */
function HeroFan({ art }: { art: readonly string[] }) {
  const cards = art.slice(0, FAN_MOST);
  const middle = (cards.length - 1) / 2;
  return (
    <div className="home-hero__fan" aria-hidden="true">
      {cards.map((src, index) => (
        <i key={`${index}-${src}`} className="home-hero__card" style={{ backgroundImage: `url("${src}")`, transform: `rotate(${(index - middle) * FAN_STEP}deg)` }} />
      ))}
    </div>
  );
}

/** An invite waiting, outlined in the accent: the pod, who asked, Join and decline. */
function HeroInvite({ invite, onJoined }: { invite: PodInvite; onJoined: (podId: string) => void }) {
  const { answering, answer } = useInviteAnswer(onJoined);
  const busy = answering === invite.id;
  return (
    <div className="home-hero__invite">
      <Knot size={38} />
      <div className="home-hero__invite-main">
        <b className="home-hero__invite-pod">{invite.pod_name}</b>
        {invite.inviter_name ? <span className="home-hero__invite-from">{invite.inviter_name}</span> : null}
      </div>
      <Button disabled={busy} onClick={() => answer(invite, true)} aria-label={`Join ${invite.pod_name ?? 'pod'}`}>
        Join
      </Button>
      <IconButton icon="close" label={`Decline ${invite.pod_name ?? 'invite'}`} variant="plain" size="s" disabled={busy} onClick={() => answer(invite, false)} />
    </div>
  );
}

/** The invite code, typed or pasted, joined with the arrow or the keyboard's Go. */
function CodeField({ focus }: { focus: boolean }) {
  const enterPod = useEnterPod();
  const [code, setCode] = useState('');
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const field = useRef<HTMLInputElement>(null);

  const complete = code.length === INVITE_CODE_LENGTH;

  useEffect(() => {
    if (!focus) return;
    field.current?.focus();
    field.current?.scrollIntoView({ block: 'center' });
  }, [focus]);

  const join = async (event: FormEvent) => {
    event.preventDefault();
    if (!complete || joining) return;
    try {
      setJoining(true);
      setError(null);
      const joined = await podApi.joinWithCode(formatInviteCode(code));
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
    <form className="home-hero__code" onSubmit={join} noValidate>
      <Input
        ref={field}
        className="h-[52px] pr-1 tracking-[0.06em]"
        value={formatInviteCode(code)}
        onChange={(event) => {
          setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, INVITE_CODE_LENGTH));
          setError(null);
        }}
        placeholder="Invite code"
        aria-label="Invite code"
        aria-describedby={error ? ERROR_ID : undefined}
        invalid={error != null}
        disabled={joining}
        autoCapitalize="characters"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="go"
        trailing={
          <button type="submit" className="home-hero__arrow" disabled={!complete || joining} aria-label="Join">
            <Icon name="arrow" size={20} />
          </button>
        }
      />
      {error ? (
        <span id={ERROR_ID} className="home-podform__error" role="alert">
          {error}
        </span>
      ) : null}
    </form>
  );
}

/** The How PodPal works card: the three cards, the title, a chevron. */
export function LearnCard() {
  return (
    <Link to={routes.learn()} state={{ fromHome: true }} className="home-how">
      <span className="home-how__thumb" aria-hidden="true">
        <i className="home-how__card home-how__card--u" />
        <i className="home-how__card home-how__card--r" />
        <i className="home-how__card home-how__card--g" />
      </span>
      <b className="home-how__title">{LEARN_TITLE}</b>
      <Icon name="next" size={18} className="home-how__chevron" />
    </Link>
  );
}
