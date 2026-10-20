/** Device storage for the saved event match (see savedEventMatch.ts) */
import Storage from 'expo-sqlite/kv-store';

import {
  deserializeSavedEventMatch,
  serializeSavedEventMatch,
  type SavedEventMatch,
} from '@/features/events/match/savedEventMatch';

const KEY = 'events.activeMatch';

export async function loadSavedEventMatch(): Promise<SavedEventMatch | null> {
  try {
    return deserializeSavedEventMatch(await Storage.getItemAsync(KEY));
  } catch {
    return null;
  }
}

/** Writes are serialised so a slow write can never land after a newer one */
let queue: Promise<unknown> = Promise.resolve();

export function saveEventMatch(saved: SavedEventMatch): Promise<void> {
  if (saved.matchState.players.length === 0) return Promise.resolve();
  const raw = serializeSavedEventMatch(saved);
  const write = queue.then(() => Storage.setItemAsync(KEY, raw));
  queue = write.catch(() => {});
  return write;
}

export function clearSavedEventMatch(): Promise<void> {
  const write = queue.then(() => Storage.removeItemAsync(KEY)).then(() => {});
  queue = write.catch(() => {});
  return write;
}
