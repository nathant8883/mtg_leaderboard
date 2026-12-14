/**
 * Which way the tracker holds the phone: on its side for the table, upright while someone
 * types a quick add (a guest's name, a quick deck), then on its side again.
 */
import { useNavigation } from 'expo-router';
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

/** The stack's transition events, as a screen's navigation object emits them */
type TransitionEvents = { addListener: (type: 'transitionEnd', listener: (e: { data?: { closing?: boolean } }) => void) => () => void };

/** How long to wait for a screen change or a turn that never reports, before carrying on */
const SETTLE_MS = 900;

/**
 * A screen held on its side (the tracker, an event's table), turned only while no screen change is
 * running: iOS can stall a screen change the phone turns during, and the app froze. Coming in, it
 * turns once the screen has come in; `ready` is false until it is on its side, so nothing is drawn
 * squeezed upright. `leave(then)` blanks the screen, turns the phone upright, and calls `then` (the
 * screen change out) once it is.
 */
export function useLandscapeScreen(): { ready: boolean; leave: (then: () => void) => void } {
  const navigation = useNavigation() as unknown as TransitionEvents;
  const { width, height } = useWindowDimensions();
  const wide = width > height;
  const [asked, setAsked] = useState(false);
  const [settled, setSettled] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const after = useRef<(() => void) | null>(null);

  // Turn once the screen has come in (or soon, when there was no screen change to wait for)
  useEffect(() => {
    let done = false;
    const turn = () => {
      if (done) return;
      done = true;
      setAsked(true);
      ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE).catch(() => setSettled(true));
    };
    const off = navigation.addListener('transitionEnd', (e) => {
      if (!e.data?.closing) turn();
    });
    const fallback = setTimeout(turn, SETTLE_MS);
    return () => {
      off();
      clearTimeout(fallback);
    };
  }, [navigation]);

  // A phone that doesn't turn (it stays upright) still gets its screen
  useEffect(() => {
    if (!asked || wide) return;
    const timer = setTimeout(() => setSettled(true), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [asked, wide]);

  // Leaving: once the blank screen is drawn (and the table's own locks are let go), turn upright
  useEffect(() => {
    if (!leaving) return;
    const go = () => {
      const then = after.current;
      after.current = null;
      then?.();
    };
    ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(go);
    const fallback = setTimeout(go, SETTLE_MS);
    return () => clearTimeout(fallback);
  }, [leaving]);

  useEffect(() => {
    if (!leaving || wide || !after.current) return;
    const then = after.current;
    after.current = null;
    then();
  }, [leaving, wide]);

  const leave = useCallback((then: () => void) => {
    after.current = then;
    setLeaving(true);
  }, []);

  return { ready: asked && (wide || settled) && !leaving, leave };
}
