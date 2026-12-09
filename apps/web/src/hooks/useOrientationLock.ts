import { useEffect, useState } from 'react';

/** Tracker pages holding landscape now. A quick add going back to landscape does so only while one is. */
let landscapeHolds = 0;

const canLock = () => 'orientation' in screen && typeof screen.orientation.lock === 'function';

/**
 * Hook to lock screen orientation to landscape using the Screen Orientation API
 *
 * Features:
 * - Automatically locks to landscape on mount
 * - Unlocks orientation on unmount
 * - Handles unsupported browsers gracefully
 * - Provides status for conditional UI rendering
 *
 * Browser Support:
 * - Chrome/Edge on Android: Full support (PWA or fullscreen)
 * - Safari iOS 16.4+: Only in installed PWA (not in browser)
 * - Firefox: Partial/inconsistent support
 * - Desktop browsers: Generally restricted
 *
 * Important: This only works reliably when:
 * 1. App is installed as PWA (on iOS)
 * 2. App is in fullscreen mode (on Android)
 * 3. May require user gesture on some platforms
 *
 * @returns Status: 'locked' | 'failed' | 'unsupported'
 */
export function useOrientationLock(playing = false) {
  const [status, setStatus] = useState<'locked' | 'failed' | 'unsupported'>('unsupported');

  useEffect(() => {
    const lockOrientation = async () => {
      // Check if Screen Orientation API is supported
      if (!('orientation' in screen) || !screen.orientation.lock) {
        console.log('[useOrientationLock] Screen Orientation API not supported in this browser');
        setStatus('unsupported');
        return;
      }

      try {
        await screen.orientation.lock('landscape');
        setStatus('locked');
        console.log('[useOrientationLock] ✅ Orientation locked to landscape');
      } catch (err) {
        const errorMessage = err instanceof Error ? err.message : 'Unknown error';
        console.warn('[useOrientationLock] Failed to lock orientation:', errorMessage);
        setStatus('failed');
      }
    };

    const unlockOrientation = () => {
      if ('orientation' in screen && screen.orientation.unlock) {
        try {
          screen.orientation.unlock();
          console.log('[useOrientationLock] Orientation unlocked');
        } catch (err) {
          console.warn('[useOrientationLock] Error unlocking orientation:', err);
        }
      }
    };

    // Lock orientation on mount
    landscapeHolds += 1;
    lockOrientation();

    // Unlock on unmount
    return () => {
      landscapeHolds -= 1;
      unlockOrientation();
    };
  }, []);

  // While the live game is on screen, hold the landscape side the phone is on, so tipping the
  // phone over doesn't spin the table round; back to either landscape side afterwards
  useEffect(() => {
    if (!playing || !('orientation' in screen) || !screen.orientation.lock) return;
    const side = screen.orientation.type;
    if (side !== 'landscape-primary' && side !== 'landscape-secondary') return;
    screen.orientation.lock(side).catch(() => {
      // Not allowed here (a browser tab rather than the installed app): nothing to hold
    });
    return () => {
      screen.orientation.lock('landscape').catch(() => {});
    };
  }, [playing]);

  return status;
}

/**
 * While a quick add is open (a guest's name, a quick deck) the phone is held upright for typing:
 * locked to portrait where the browser allows it (the installed app on Android), and wherever it
 * doesn't, turning the phone upright shows the form instead of the "Rotate your phone" cover
 * (`play-typing` on the root, styles/play.css). Back to landscape when it closes.
 */
export function usePortraitForm() {
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('play-typing');
    if (canLock()) screen.orientation.lock('portrait').catch(() => {});
    return () => {
      root.classList.remove('play-typing');
      if (landscapeHolds > 0 && canLock()) screen.orientation.lock('landscape').catch(() => {});
    };
  }, []);
}
