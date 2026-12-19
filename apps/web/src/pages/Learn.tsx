import { everyoneTiles, LEARN_PANELS, LEARN_TITLE } from '@podpal/core';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState, type TouchEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

import { askInviteFocus } from '../components/home/inviteFocus';
import { StartPodSheet } from '../components/home/StartPodSheet';
import { LearnPicture } from '../components/learn/LearnPictures';
import { useAuth } from '../contexts/AuthContext';
import { usePod } from '../contexts/PodContext';
import { routes } from '../routes';
import { everyoneApi } from '../services/api';
import { Button, IconButton } from '../ui';

/** How far a finger has to travel sideways, in px, to turn the panel. */
const SWIPE = 48;

/**
 * How PodPal works: six panels, each a picture, a title and one line (the words are core's
 * LEARN_PANELS), turned with Next or a swipe. Close, and Done on the last, go back to where it was
 * opened from. With no pod the last ends in Start a pod and Join instead of Done.
 */
export function Learn() {
  const navigate = useNavigate();
  const location = useLocation();
  const { currentPlayer, isGuest } = useAuth();
  const { currentPod, loading: podLoading } = usePod();
  const [index, setIndex] = useState(0);
  const [starting, setStarting] = useState(false);
  const touch = useRef<{ x: number; y: number } | null>(null);

  // Everyone's most played commanders give the pictures their art
  const everyone = useQuery({ queryKey: ['everyone'], queryFn: () => everyoneApi.get(), enabled: !isGuest });
  const art = useMemo(() => everyoneTiles(everyone.data).flatMap((tile) => (tile.imageUrl ? [tile.imageUrl] : [])), [everyone.data]);

  const count = LEARN_PANELS.length;
  const panel = LEARN_PANELS[index];
  const last = index === count - 1;
  const podless = !isGuest && !!currentPlayer && !currentPod && !podLoading;
  const opened = location.key !== 'default';
  const fromHome = opened && (location.state as { fromHome?: boolean } | null)?.fromHome === true;

  const leave = () => (opened ? navigate(-1) : navigate(routes.home(), { replace: true }));
  const turn = (by: number) => setIndex((at) => Math.min(count - 1, Math.max(0, at + by)));

  // Back on Everyone, with the focus in the invite code
  const join = () => {
    askInviteFocus();
    if (fromHome) navigate(-1);
    else navigate(routes.home(), { replace: true });
  };

  // The arrow keys turn the panels too
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.target instanceof HTMLInputElement) return;
      if (event.key === 'ArrowRight') setIndex((at) => Math.min(count - 1, at + 1));
      else if (event.key === 'ArrowLeft') setIndex((at) => Math.max(0, at - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [count]);

  const onTouchStart = (event: TouchEvent) => {
    const point = event.touches[0];
    touch.current = point ? { x: point.clientX, y: point.clientY } : null;
  };
  const onTouchEnd = (event: TouchEvent) => {
    const start = touch.current;
    const point = event.changedTouches[0];
    touch.current = null;
    if (!start || !point) return;
    const dx = point.clientX - start.x;
    const dy = point.clientY - start.y;
    if (Math.abs(dx) < SWIPE || Math.abs(dx) < Math.abs(dy)) return;
    turn(dx < 0 ? 1 : -1);
  };

  return (
    <div className="learn" aria-label={LEARN_TITLE} role="region">
      <div className="learn-top">
        <IconButton icon="close" label="Close" onClick={leave} />
      </div>

      <div className="learn-body" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        <div key={panel.key} className="learn-panel">
          <div className="learn-ill">
            <LearnPicture panel={panel.key} art={art} />
          </div>
          <div className="learn-copy">
            <h1 className="learn-copy__title">{panel.title}</h1>
            <p className="learn-copy__line">{panel.line}</p>
          </div>
        </div>
      </div>

      <div className="learn-dots" aria-hidden="true">
        {LEARN_PANELS.map((item, at) => (
          <i key={item.key} className={at === index ? 'learn-dots__dot learn-dots__dot--on' : 'learn-dots__dot'} />
        ))}
      </div>

      {!last ? (
        <div className="learn-foot">
          <Button block className="h-[54px]" onClick={() => turn(1)}>
            Next
          </Button>
        </div>
      ) : podless ? (
        <div className="learn-foot learn-foot--two">
          <Button icon="plus" className="h-[54px]" onClick={() => setStarting(true)}>
            Start a pod
          </Button>
          <Button variant="secondary" icon="link" className="h-[54px]" onClick={join}>
            Join
          </Button>
        </div>
      ) : (
        <div className="learn-foot">
          <Button block className="h-[54px]" onClick={leave}>
            Done
          </Button>
        </div>
      )}

      {/* In the new pod: back where it was opened from, or its home */}
      <StartPodSheet open={starting} closeOnBack={false} onClose={() => setStarting(false)} onStarted={() => (fromHome ? navigate(-1) : navigate(routes.home(), { replace: true }))} />
    </div>
  );
}
