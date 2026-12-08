import { useEffect, useState } from 'react';

import { pushApi } from '../../services/api';
import { Row, showToast, Switch } from '../../ui';
import { pushIsOn, pushRegistration, turnPushOff, turnPushOn } from './push';

interface Ready {
  registration: ServiceWorkerRegistration;
  publicKey: string;
}

/**
 * The Notifications switch for this device. Nothing at all when the browser can't take push,
 * the app's service worker isn't running, or the server sends no web push.
 */
export function NotificationsRow() {
  const [ready, setReady] = useState<Ready | null>(null);
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let stale = false;
    (async () => {
      const registration = await pushRegistration();
      if (!registration) return;
      const { public_key: publicKey } = await pushApi.webKey();
      if (!publicKey) return;
      const isOn = await pushIsOn(registration);
      if (stale) return;
      setReady({ registration, publicKey });
      setOn(isOn);
    })().catch((err) => console.error('Error reading notifications:', err));
    return () => {
      stale = true;
    };
  }, []);

  if (!ready) return null;

  const change = async (next: boolean) => {
    setBusy(true);
    try {
      if (next) {
        const granted = await turnPushOn(ready.registration, ready.publicKey);
        if (!granted) showToast('Notifications are blocked for this site');
        setOn(granted);
      } else {
        await turnPushOff(ready.registration);
        setOn(false);
      }
    } catch (err) {
      console.error('Error changing notifications:', err);
      showToast(next ? "Couldn't turn notifications on" : "Couldn't turn notifications off");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Row>
      <Switch label="Notifications" checked={on} onChange={change} disabled={busy} className="w-full" />
    </Row>
  );
}
