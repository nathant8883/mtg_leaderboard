/** Web push on this device: subscribing with the server's VAPID key, and the token the server keeps. */
import { pushApi } from '../../services/api';

/** The browser can take push messages at all. */
export function pushSupported(): boolean {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

/** A VAPID key as the server sends it (base64url) to the bytes pushManager.subscribe takes. */
export function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const padded = (base64url + '='.repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(padded);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

function sameKey(subscription: PushSubscription, key: Uint8Array): boolean {
  const current = subscription.options.applicationServerKey;
  if (!current) return false;
  const bytes = new Uint8Array(current);
  return bytes.length === key.length && bytes.every((byte, index) => byte === key[index]);
}

const token = (subscription: PushSubscription) => JSON.stringify(subscription);

/** The app's service worker registration; none in a dev build, where the worker is off. */
export async function pushRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (!pushSupported()) return null;
  return (await navigator.serviceWorker.getRegistration()) ?? null;
}

/** Pushes reach this device for the signed-in player. */
export async function pushIsOn(registration: ServiceWorkerRegistration): Promise<boolean> {
  if (Notification.permission !== 'granted') return false;
  return (await registration.pushManager.getSubscription()) != null;
}

/** Asks for permission, subscribes and registers the device. False when permission was refused. */
export async function turnPushOn(registration: ServiceWorkerRegistration, publicKey: string): Promise<boolean> {
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return false;
  const key = keyBytes(publicKey);
  let subscription = await registration.pushManager.getSubscription();
  // One made with another key can't receive this server's messages
  if (subscription && !sameKey(subscription, key)) {
    await subscription.unsubscribe();
    subscription = null;
  }
  subscription ??= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  await pushApi.addTarget({ kind: 'web', token: token(subscription) });
  return true;
}

export async function turnPushOff(registration: ServiceWorkerRegistration): Promise<void> {
  const subscription = await registration.pushManager.getSubscription();
  if (!subscription) return;
  await pushApi.removeTarget({ kind: 'web', token: token(subscription) });
  await subscription.unsubscribe();
}
