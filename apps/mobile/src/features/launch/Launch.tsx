import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';

import { launchOver, launchReady, LoadingScreen } from '@/features/launch/LoadingScreen';
import { useAuth } from '@/lib/auth/AuthProvider';

/**
 * The launch intro over the app until it has handed off: it plays its beat, waits for the session
 * if it isn't known yet, then hands off to the app under it (LaunchStage) and goes. Once a launch:
 * mounted beside the navigator, inside the session.
 */
export function Launch() {
  const { status } = useAuth();
  const ready = status !== 'loading';
  const [over, setOver] = useState(launchOver);

  useEffect(() => {
    if (!ready) return;
    // Whatever became of the intro's own picture, the app is here now
    SplashScreen.hide();
    launchReady();
  }, [ready]);

  if (over) return null;
  return <LoadingScreen onDone={() => setOver(true)} />;
}
