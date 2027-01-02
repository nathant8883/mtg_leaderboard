/**
 * What was done with an Undo toast and has not been sent yet: a game, deck, player or pod deleted,
 * a pod left, someone removed from one. It lives above the pages, so the page it was done on may
 * close. The request goes when the toast does, or at once when the app is put away.
 */
import { useSyncExternalStore } from 'react';

import { apiDetail } from '../components/home/apiDetail';
import { dismissToast, showToast } from '../ui';

/** How long Undo is there: as long as its toast. */
const HOLD_MS = 5000;

export interface Hold {
  /** The toast. */
  message: string;
  /** Sends it. */
  run: () => Promise<unknown>;
  /** What to say if it could not be done. */
  failed: string;
  /** Puts back what was changed on screen, after Undo or a refusal. Showing the thing again is done already. */
  restore?: () => void;
  /** Once it is done, before it stops being hidden: takes it out of what is loaded. */
  after?: () => unknown;
}

let hidden: ReadonlySet<string> = new Set();
const listeners = new Set<() => void>();
const waiting = new Map<string, { timer: number; send: () => void }>();

function setHidden(key: string, on: boolean) {
  const next = new Set(hidden);
  if (on) next.add(key);
  else next.delete(key);
  hidden = next;
  listeners.forEach((listener) => listener());
}

/** Hides `key` from every list and sends the request once Undo has gone. */
export function hold(key: string, { message, run, failed, restore, after }: Hold): void {
  if (waiting.has(key)) return;
  setHidden(key, true);
  const send = async () => {
    waiting.delete(key);
    try {
      await run();
    } catch (error) {
      console.error(`Error sending ${key}:`, error);
      setHidden(key, false);
      restore?.();
      showToast(apiDetail(error) ?? failed);
      return;
    }
    try {
      await after?.();
    } catch (error) {
      console.error(`Error loading after ${key}:`, error);
    }
    setHidden(key, false);
  };
  const timer = window.setTimeout(send, HOLD_MS);
  waiting.set(key, { timer, send });
  showToast(message, {
    id: key,
    duration: HOLD_MS,
    actionLabel: 'Undo',
    onAction: () => {
      // Already sent: too late
      if (!waiting.delete(key)) return;
      window.clearTimeout(timer);
      setHidden(key, false);
      restore?.();
    },
  });
}

/** Sends everything still waiting for its toast to go. */
function sendHeld() {
  for (const [key, held] of [...waiting]) {
    window.clearTimeout(held.timer);
    dismissToast(key);
    held.send();
  }
}

window.addEventListener('pagehide', sendHeld);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') sendHeld();
});

/** The keys of what is on its way out: `pod:ID`, `game:ID`, `member:PODID:PLAYERID`. */
export function useHeld(): ReadonlySet<string> {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => hidden,
  );
}

export const podHeldKey = (podId: string) => `pod:${podId}`;
export const memberHeldKey = (podId: string, playerId: string) => `member:${podId}:${playerId}`;
