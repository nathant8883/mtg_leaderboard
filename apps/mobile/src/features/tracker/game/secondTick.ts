/**
 * One shared once-a-second tick for the live game's clocks: the game's own time, the turn
 * timers and the menu's clock pill. Only what shows a clock redraws on it, so the seats
 * aren't drawn again every second.
 */
import { useSyncExternalStore } from 'react';

const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;
let at = Date.now();

export function subscribeSecondTick(listener: () => void): () => void {
  listeners.add(listener);
  if (timer === null) {
    at = Date.now();
    timer = setInterval(() => {
      at = Date.now();
      listeners.forEach((each) => each());
    }, 1000);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer !== null) {
      clearInterval(timer);
      timer = null;
    }
  };
}

const lastTick = () => at;

/** The time of the latest tick (ms); the caller redraws on every tick */
export function useSecondTick(): number {
  return useSyncExternalStore(subscribeSecondTick, lastTick);
}
