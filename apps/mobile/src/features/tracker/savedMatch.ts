/**
 * The in-progress game, saved on every change so it can be resumed after the
 * app is closed (web keeps the same thing in localStorage `mtg_active_match`).
 */
import type { MatchState } from '@podpal/core';
import Storage from 'expo-sqlite/kv-store';

import { deserializeMatchState, serializeMatchState, shouldPersist } from '@/features/tracker/matchState';

const KEY = 'tracker.activeMatch';

export async function loadSavedMatch(): Promise<MatchState | null> {
  try {
    return deserializeMatchState(await Storage.getItemAsync(KEY));
  } catch {
    return null;
  }
}

/** Writes are serialised so a slow write can never land after a newer one */
let queue: Promise<unknown> = Promise.resolve();

export function saveMatch(state: MatchState): Promise<void> {
  if (!shouldPersist(state)) return Promise.resolve();
  const raw = serializeMatchState(state);
  const write = queue.then(() => Storage.setItemAsync(KEY, raw));
  queue = write.catch(() => {});
  return write;
}

export function clearSavedMatch(): Promise<void> {
  const write = queue.then(() => Storage.removeItemAsync(KEY)).then(() => {});
  queue = write.catch(() => {});
  return write;
}
