import { useEffect, useState, useSyncExternalStore } from 'react';

import { useReducedMotion } from '../../../ui';

/** The landing's clock: ms since the tab opened, ticking each frame until `end`, then still. */
export interface LandingClock {
  get: () => number;
  subscribe: (listener: () => void) => () => void;
}

const SETTLED = Number.POSITIVE_INFINITY;

function createClock(start: number): LandingClock & { set: (t: number) => void } {
  let now = start;
  const listeners = new Set<() => void>();
  return {
    get: () => now,
    set: (t) => {
      now = t;
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/** Plays the landing once from when the tab opens; with reduced motion it is settled from the start. */
export function useLandingClock(end: number): LandingClock {
  const reduced = useReducedMotion();
  const [clock] = useState(() => createClock(reduced ? SETTLED : 0));
  // Taken when the tab opens: the data coming back again doesn't replay it
  const [until] = useState(end);
  useEffect(() => {
    if (reduced) {
      clock.set(SETTLED);
      return;
    }
    const started = performance.now();
    let request = 0;
    const tick = () => {
      const t = performance.now() - started;
      if (t >= until) {
        clock.set(SETTLED);
        return;
      }
      clock.set(t);
      request = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(request);
  }, [clock, reduced, until]);
  return clock;
}

/** The clock's moment, or undefined once everything has landed. Re-renders only the part that reads it. */
export function useLandingTime(clock: LandingClock): number | undefined {
  const t = useSyncExternalStore(clock.subscribe, clock.get, clock.get);
  return t === SETTLED ? undefined : t;
}
