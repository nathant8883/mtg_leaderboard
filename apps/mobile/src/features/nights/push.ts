/**
 * Push notifications: this device's Expo push token registered for the signed-in player, the
 * Settings switch, and a tap on a notification opening the page it is about. Permission is
 * only ever asked for from the switch.
 */
import { pushAddTarget, pushRemoveTarget } from '@podpal/api-client';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { router, type Href } from 'expo-router';
import Storage from 'expo-sqlite/kv-store';
import { useEffect } from 'react';
import { Linking } from 'react-native';

import { routeFromPushUrl } from '@/features/nights/nightLogic';
import { PLATFORM } from '@/lib/config';

/** '0' once the player has switched notifications off on this device. */
const ENABLED_KEY = 'push.enabled';
/** The token last registered, so it can be taken off again. */
const TOKEN_KEY = 'push.token';

/** The browser preview has no Expo push. */
export const pushAvailable = PLATFORM !== 'web';

if (pushAvailable) {
  // Shown while the app is open too, as it is when it isn't
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
}

/** The server sends without a channel, which is Android's `default`. Made before asking, so Android 13 can ask. */
async function ensureChannel() {
  if (PLATFORM !== 'android') return;
  await Notifications.setNotificationChannelAsync('default', {
    name: 'Game nights',
    importance: AndroidImportance.HIGH,
  });
}

async function expoToken(): Promise<string> {
  const projectId = (Constants.expoConfig?.extra?.eas as { projectId?: string } | undefined)?.projectId ?? Constants.easConfig?.projectId;
  const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
  return data;
}

async function register() {
  await ensureChannel();
  const token = await expoToken();
  await pushAddTarget({ body: { kind: 'expo', token }, throwOnError: true });
  await Storage.setItemAsync(TOKEN_KEY, token);
}

/** On sign-in: register this device when the player already allowed notifications and hasn't switched them off. */
export async function registerPushIfAllowed(): Promise<void> {
  if (!pushAvailable) return;
  if ((await Storage.getItemAsync(ENABLED_KEY)) === '0') return;
  const permission = await Notifications.getPermissionsAsync();
  if (!permission.granted) return;
  await register();
}

/** Whether the Settings switch is on: allowed, not switched off, and this device registered. */
export async function pushIsOn(): Promise<boolean> {
  if (!pushAvailable) return false;
  if ((await Storage.getItemAsync(ENABLED_KEY)) === '0') return false;
  if (!(await Storage.getItemAsync(TOKEN_KEY))) return false;
  return (await Notifications.getPermissionsAsync()).granted;
}

/** The switch turned on: ask (or send to the phone's settings when it can't ask any more), then register. */
export async function turnPushOn(): Promise<boolean> {
  await ensureChannel();
  let permission = await Notifications.getPermissionsAsync();
  if (!permission.granted && permission.canAskAgain) permission = await Notifications.requestPermissionsAsync();
  if (!permission.granted) {
    if (!permission.canAskAgain) await Linking.openSettings();
    return false;
  }
  await register();
  await Storage.setItemAsync(ENABLED_KEY, '1');
  return true;
}

/** The switch turned off: this device stops getting the player's notifications. */
export async function turnPushOff(): Promise<void> {
  const token = (await Storage.getItemAsync(TOKEN_KEY)) ?? (await expoToken().catch(() => null));
  if (token) await pushRemoveTarget({ body: { kind: 'expo', token }, throwOnError: true });
  await Storage.setItemAsync(ENABLED_KEY, '0');
  await Storage.removeItemAsync(TOKEN_KEY);
}

/** Signing out: the device stops getting this player's notifications (the switch is left as it was). */
export async function forgetPushTarget(): Promise<void> {
  if (!pushAvailable) return;
  const token = await Storage.getItemAsync(TOKEN_KEY);
  if (!token) return;
  await pushRemoveTarget({ body: { kind: 'expo', token } }).catch(() => {});
  await Storage.removeItemAsync(TOKEN_KEY);
}

/** Notifications already opened, so the last one isn't opened again when the navigator comes back. */
const opened = new Set<string>();

function open(response: Notifications.NotificationResponse) {
  const { identifier, content } = response.notification.request;
  if (opened.has(identifier)) return;
  opened.add(identifier);
  const route = routeFromPushUrl(content.data?.url);
  if (route) router.push(route as Href);
}

/**
 * While signed in: register the device when allowed, and open what a tapped notification is
 * about, whether the tap started the app or found it running.
 */
export function usePush(signedIn: boolean, playerId: string | null | undefined) {
  useEffect(() => {
    if (!signedIn || !playerId || !pushAvailable) return;
    void registerPushIfAllowed().catch(() => {});
  }, [signedIn, playerId]);

  useEffect(() => {
    if (!signedIn || !pushAvailable) return;
    const last = Notifications.getLastNotificationResponse();
    if (last) open(last);
    const subscription = Notifications.addNotificationResponseReceivedListener(open);
    return () => subscription.remove();
  }, [signedIn]);
}
