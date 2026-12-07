import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { FadeOut } from 'react-native-reanimated';

import { LoadingScreen } from '@/features/launch/LoadingScreen';
import { useReducedMotion } from '@/features/tracker/parts';
import { useAuth } from '@/lib/auth/AuthProvider';
import { useTheme } from '@/theme';

/**
 * The loading screen over the app until the session is known, then it fades away and the
 * app is underneath. Mounted beside the navigator, inside the session.
 */
export function Launch() {
  const { status } = useAuth();
  const { motion } = useTheme();
  const reduced = useReducedMotion();
  const ready = status !== 'loading';

  useEffect(() => {
    // Whatever became of the loading screen's own picture, the app is here now
    if (ready) SplashScreen.hide();
  }, [ready]);

  if (ready) return null;
  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.over]} exiting={reduced ? undefined : FadeOut.duration(motion.base)}>
      <LoadingScreen />
    </Animated.View>
  );
}

const styles = StyleSheet.create({ over: { zIndex: 2000 } });
