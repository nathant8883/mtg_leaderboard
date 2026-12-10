import { POWER_LAND } from '@podpal/core';
import { useEffect, useState } from 'react';
import { cancelAnimation, Easing, useReducedMotion, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';

/** The landing's curve on the UI thread: `easeOutCubic` in @podpal/core. */
export function landEase(x: number): number {
  'worklet';
  const c = x < 0 ? 0 : x > 1 ? 1 : x;
  return 1 - (1 - c) * (1 - c) * (1 - c);
}

/** 0 to 1 over `ms` from `from`, eased out: `landFade` in @podpal/core. */
export function landFade(t: number, from: number, ms: number): number {
  'worklet';
  return landEase((t - from) / ms);
}

/** The number as it counts up with the needle: `powerLandFrame(t, value).value` in @podpal/core. */
export function landValue(t: number, value: number): number {
  'worklet';
  return 1 + (value - 1) * landFade(t, POWER_LAND.needleFrom, POWER_LAND.needleMs);
}

/** The landing's clock in ms on the UI thread, played once from when the tab opens to `end`. With reduced
 *  motion it stands at the end from the start. */
export function useLandingClock(end: number): SharedValue<number> {
  const reduced = useReducedMotion();
  // Taken when the tab opens: the data coming back again doesn't replay it
  const [until] = useState(end);
  const t = useSharedValue(reduced ? until : 0);
  useEffect(() => {
    if (reduced) {
      cancelAnimation(t);
      t.set(until);
      return;
    }
    t.set(0);
    t.set(withTiming(until, { duration: until, easing: Easing.linear }));
    return () => cancelAnimation(t);
  }, [reduced, t, until]);
  return t;
}
