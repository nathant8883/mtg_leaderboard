/**
 * Deletes in the admin screens are one tap with an Undo toast. The thing is hidden at once, and
 * the request goes when the toast does: Undo brings it back and nothing is sent. Leaving the
 * admin screens, or the app going to the background, sends what is still held.
 */
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { apiErrorMessage } from '@/features/manage/apiError';
import { queryClient } from '@/lib/api';
import { dismissToast, showToast } from '@/ui';

export type HeldKind = 'game' | 'deck' | 'player' | 'pod';

interface Held {
  key: string;
  toastId: string;
  timer: ReturnType<typeof setTimeout>;
  run: () => Promise<unknown>;
  failed: string;
}

/** How long the toast stays, and so how long a delete is held. */
const HOLD_MS = 5000;

const held = new Map<string, Held>();
/** Sent and waiting for the lists to load again: still hidden. */
const sending = new Set<string>();
let hidden: ReadonlySet<string> = new Set();
const listeners = new Set<() => void>();

function publish() {
  hidden = new Set([...held.keys(), ...sending]);
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const keyOf = (kind: HeldKind, id: string) => `${kind}:${id}`;

async function send(entry: Held) {
  held.delete(entry.key);
  sending.add(entry.key);
  publish();
  try {
    await entry.run();
    await queryClient.invalidateQueries();
  } catch (problem) {
    showToast(apiErrorMessage(problem, entry.failed));
  } finally {
    sending.delete(entry.key);
    publish();
  }
}

/** Hides the thing, shows "<message>" with Undo, and deletes it when the toast goes. */
export function holdDelete(kind: HeldKind, id: string, message: string, run: () => Promise<unknown>, failed: string): void {
  const key = keyOf(kind, id);
  if (held.has(key) || sending.has(key)) return;
  const entry: Held = {
    key,
    run,
    failed,
    toastId: `delete-${key}`,
    timer: setTimeout(() => void send(entry), HOLD_MS),
  };
  held.set(key, entry);
  showToast(message, {
    id: entry.toastId,
    duration: HOLD_MS,
    actionLabel: 'Undo',
    onAction: () => {
      clearTimeout(entry.timer);
      held.delete(key);
      publish();
    },
  });
  publish();
}

/** Sends every delete still held, now. */
export function sendHeldDeletes(): void {
  for (const entry of [...held.values()]) {
    clearTimeout(entry.timer);
    dismissToast(entry.toastId);
    void send(entry);
  }
}

/** What is deleted or about to be: lists leave these out. */
export function useHiddenByDelete(): (kind: HeldKind, id: string | null | undefined) => boolean {
  const now = useSyncExternalStore(subscribe, () => hidden, () => hidden);
  return (kind, id) => (id ? now.has(keyOf(kind, id)) : false);
}

AppState.addEventListener('change', (state) => {
  if (state !== 'active') sendHeldDeletes();
});
