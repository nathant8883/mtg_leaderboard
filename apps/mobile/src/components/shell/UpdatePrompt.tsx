/**
 * A new version of the app's code, as the website's update banner: looked for whenever the app
 * comes back to the front, downloaded quietly, then offered as a toast that restarts into it.
 * Games waiting to sync go first, and nothing shows during a live game.
 */
import { useSegments } from 'expo-router';
import * as Updates from 'expo-updates';
import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { getQueueStatus, subscribeQueueStatus } from '@/lib/offlineQueue';
import { dismissToast, showToast } from '@/ui';

const TOAST_ID = 'app-update';
/** The live game's screens: an update never interrupts one. */
const IN_GAME = new Set(['tracker', 'event-match']);

async function fetchNewer() {
  try {
    const found = await Updates.checkForUpdateAsync();
    if (found.isAvailable) await Updates.fetchUpdateAsync();
  } catch {
    // Offline or the server is away: the next time the app comes to the front tries again
  }
}

function restart() {
  void Updates.reloadAsync().catch(() => undefined);
}

function games(count: number) {
  return count === 1 ? '1 game' : `${count} games`;
}

export function UpdatePrompt() {
  const { isUpdatePending } = Updates.useUpdates();
  const [first] = useSegments();
  const queue = useSyncExternalStore(subscribeQueueStatus, getQueueStatus, getQueueStatus);
  const inGame = IN_GAME.has(first ?? '');
  const waiting = queue.pending.length;

  useEffect(() => {
    if (!Updates.isEnabled) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void fetchNewer();
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (!isUpdatePending || inGame) {
      dismissToast(TOAST_ID);
      return;
    }
    if (waiting > 0) {
      showToast(`Update after ${games(waiting)} sync`, { id: TOAST_ID, duration: null, actionLabel: 'Update now', onAction: restart });
    } else {
      showToast('Update available', { id: TOAST_ID, duration: null, actionLabel: 'Update', onAction: restart });
    }
  }, [isUpdatePending, inGame, waiting]);

  return null;
}
