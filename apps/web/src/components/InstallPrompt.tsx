import { useState, useEffect } from 'react';
import { Button, IconButton } from '../ui';

/** Chrome's install event: held until the Install button is pressed */
interface InstallEvent extends Event {
  prompt: () => void;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/**
 * InstallPrompt Component
 *
 * Offers to install the PWA, by itself, once per device until dismissed.
 *
 * - Chrome, Edge, Android: the browser's own install prompt behind an Install button
 * - iOS Safari, which has no such prompt: where Add to Home Screen is
 * - Already installed, or dismissed before: nothing
 */
function InstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState<InstallEvent | null>(null);
  const [showPrompt, setShowPrompt] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);
  const [isDismissed, setIsDismissed] = useState(false);

  useEffect(() => {
    // Check if app is already installed (running in standalone mode)
    const standalone = window.matchMedia('(display-mode: standalone)').matches;
    setIsStandalone(standalone);

    // Check if user has dismissed the prompt
    const dismissed = localStorage.getItem('pwa-install-dismissed');
    setIsDismissed(dismissed === 'true');

    // Detect iOS
    const iOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !('MSStream' in window);
    setIsIOS(iOS);

    // Listen for beforeinstallprompt event (Chrome/Edge/Android)
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as InstallEvent);
      setShowPrompt(true);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);

    // Show prompt for iOS after a delay (if not dismissed and not standalone)
    if (iOS && !standalone && !dismissed) {
      setTimeout(() => {
        setShowPrompt(true);
      }, 3000); // Show after 3 seconds
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    };
  }, []);

  const handleInstall = async () => {
    if (!deferredPrompt) return;

    // Show the install prompt
    deferredPrompt.prompt();

    // Wait for the user to respond to the prompt
    await deferredPrompt.userChoice;

    // Clear the deferred prompt
    setDeferredPrompt(null);
    setShowPrompt(false);
  };

  const handleDismiss = () => {
    setShowPrompt(false);
    localStorage.setItem('pwa-install-dismissed', 'true');
    setIsDismissed(true);
  };

  // Don't show if app is already installed, dismissed, or prompt not ready
  if (isStandalone || isDismissed || !showPrompt) return null;

  return (
    <div className="play-install" role="dialog" aria-label="Install PodPal">
      <span className="play-knot play-install__knot" />
      <div className="play-install__words">
        <h3>Install PodPal</h3>
        {/* iOS has no install prompt of its own: this is where to find it */}
        {isIOS ? <p>Share, then Add to Home Screen</p> : null}
      </div>
      {isIOS ? null : (
        <Button size="s" onClick={handleInstall}>
          Install
        </Button>
      )}
      <IconButton icon="close" label="Dismiss" variant="plain" size="s" onClick={handleDismiss} />
    </div>
  );
}

export default InstallPrompt;
