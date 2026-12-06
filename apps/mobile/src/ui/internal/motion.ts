/** Motion helpers: the tokens' easing curves for Reanimated, and the reduced-motion setting. */
import { motion } from '@podpal/tokens';
import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import { Easing } from 'react-native-reanimated';

export const easeStandard = Easing.bezier(...motion.easeStandard);
export const easeExit = Easing.bezier(...motion.easeExit);

/** True while the device asks for less motion. Follows the setting as it changes. */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled().then((value) => {
      if (live) setReduced(value);
    });
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => {
      live = false;
      subscription.remove();
    };
  }, []);
  return reduced;
}
