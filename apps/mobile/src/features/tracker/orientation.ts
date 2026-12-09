/**
 * Which way the tracker holds the phone: on its side for the table, upright while someone
 * types a quick add (a guest's name, a quick deck), then on its side again.
 */
import * as ScreenOrientation from 'expo-screen-orientation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useWindowDimensions } from 'react-native';

/** Tracker screens holding landscape now. A form leaving portrait goes back to landscape only while one is. */
let landscapeHolds = 0;

/**
 * Landscape while mounted, portrait again on the way out (event matches use it too). While
 * `playing` (the live game is on screen) it holds the landscape side the phone is on, so tipping
 * the phone over doesn't spin the table round.
 */
export function useLandscape(playing = false) {
  // Declared first so that on the way out its cleanup runs before the portrait lock below
  useEffect(() => {
    if (!playing) return;
    let cancelled = false;
    ScreenOrientation.getOrientationAsync()
      .then((now) => {
        if (cancelled) return;
        const side =
          now === ScreenOrientation.Orientation.LANDSCAPE_LEFT
            ? ScreenOrientation.OrientationLock.LANDSCAPE_LEFT
            : now === ScreenOrientation.Orientation.LANDSCAPE_RIGHT
              ? ScreenOrientation.OrientationLock.LANDSCAPE_RIGHT
              : null;
        if (side !== null) return ScreenOrientation.lockAsync(side);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE).catch(() => {});
    };
  }, [playing]);

  useEffect(() => {
    landscapeHolds += 1;
    ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE).catch(() => {});
    return () => {
      landscapeHolds -= 1;
      ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
    };
  }, []);
}

/**
 * Upright while mounted, for a form someone types into. `ready` turns true once the screen is
 * upright (or straight away where the app can't turn it). `leave(then)` turns the phone back on
 * its side and calls `then` once it is, so the table comes back as it was, never squeezed upright.
 */
export function usePortrait(): { ready: boolean; leave: (then: () => void) => void } {
  const { width, height } = useWindowDimensions();
  const upright = height > width;
  const [refused, setRefused] = useState(false);
  const after = useRef<(() => void) | null>(null);

  useEffect(() => {
    ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => setRefused(true));
    return () => {
      if (landscapeHolds > 0) ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE).catch(() => {});
    };
  }, []);

  useEffect(() => {
    if (upright || !after.current) return;
    const then = after.current;
    after.current = null;
    then();
  }, [upright]);

  const leave = useCallback(
    (then: () => void) => {
      if (!upright) {
        then();
        return;
      }
      after.current = then;
      ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE).catch(() => {
        // Not turned back (a browser that can't lock): the form goes anyway
        const pending = after.current;
        after.current = null;
        pending?.();
      });
    },
    [upright],
  );

  return { ready: upright || refused, leave };
}
