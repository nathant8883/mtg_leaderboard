/**
 * Delete, Remove from pod, Leave pod: one tap with an Undo toast. The thing is hidden at once, and
 * the request goes when the toast does: Undo brings it back and nothing is sent. It lives above
 * the pages, so closing the one it was pressed on changes nothing; the app going to the background
 * sends what is still held.
 */
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { createHolds, type Hold } from '@/features/admin/holds';
import { apiErrorMessage } from '@/features/manage/apiError';
import { queryClient } from '@/lib/api';
import { dismissToast, showToast } from '@/ui';

/**
 * `myPod` is a pod I am leaving (an admin still sees it in All pods); `member` is `podId/playerId`;
 * `current` is the pod I am in, with no other of mine to go to: meanwhile I have none.
 */
export type HeldKind = 'game' | 'deck' | 'player' | 'pod' | 'myPod' | 'member' | 'current';

const holds = createHolds({
  show: (id, message, ms, onUndo) => showToast(message, { id, duration: ms, actionLabel: 'Undo', onAction: onUndo }),
  dismiss: dismissToast,
  reload: () => queryClient.invalidateQueries(),
  refused: (problem, failed) => showToast(apiErrorMessage(problem, failed)),
});

export const heldKey = (kind: HeldKind, id: string) => `${kind}:${id}`;

/** Hides what `keys` name, shows the message with Undo, and sends the request when the toast goes. */
export function holdRequest(hold: Hold): void {
  holds.hold(hold);
}

/** Hides the thing, shows "<message>" with Undo, and deletes it when the toast goes. */
export function holdDelete(kind: HeldKind, id: string, message: string, run: () => Promise<unknown>, failed: string): void {
  holds.hold({ keys: [heldKey(kind, id)], message, run, failed });
}

/** Sends everything still held, now. */
export function sendHeldDeletes(): Promise<void> {
  return holds.sendAll();
}

/** What is taken away or about to be: lists leave these out. */
export function useHiddenByDelete(): (kind: HeldKind, id: string | null | undefined) => boolean {
  const now = useSyncExternalStore(holds.subscribe, holds.hidden, holds.hidden);
  return (kind, id) => (id ? now.has(heldKey(kind, id)) : false);
}

AppState.addEventListener('change', (state) => {
  if (state !== 'active') void sendHeldDeletes();
});
