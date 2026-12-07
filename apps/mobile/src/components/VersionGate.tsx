import { metaGetAppConfigOptions } from '@podpal/api-client/query';
import { useQuery } from '@tanstack/react-query';
import * as Application from 'expo-application';
import * as Linking from 'expo-linking';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState, type ReactNode } from 'react';
import { Platform, View } from 'react-native';

import { onUpgradeRequired } from '@/lib/api';
import { APP_VERSION } from '@/lib/config';
import { makeStyles } from '@/theme';
import { Button, Text } from '@/ui';

/** '1.4.2' -> [1, 4, 2]; unparseable sorts lowest, matching the server's check */
function parseVersion(version: string): number[] {
  const parts = version.split(/[+-]/)[0].split('.').map(Number);
  return parts.some(Number.isNaN) ? [0] : parts;
}

export function isOlder(version: string, than: string): boolean {
  const a = parseVersion(version);
  const b = parseVersion(than);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    if (diff !== 0) return diff < 0;
  }
  return false;
}

/** The bundle id on iOS, the application id on Android; none in a browser, which has no store to go to. */
const APP_ID = Application.applicationId;

/**
 * Opens this app's page in the store. Google Play takes the application id. The App Store
 * wants the listing's own number, which the app does not carry, so Apple is asked for the
 * listing by bundle id; without an answer the App Store itself is opened.
 */
async function openStore(): Promise<void> {
  if (!APP_ID) return;
  try {
    if (Platform.OS === 'android') {
      await Linking.openURL(`market://details?id=${APP_ID}`).catch(() => Linking.openURL(`https://play.google.com/store/apps/details?id=${APP_ID}`));
      return;
    }
    const listing = await fetch(`https://itunes.apple.com/lookup?bundleId=${encodeURIComponent(APP_ID)}`)
      .then((response) => response.json() as Promise<{ results?: { trackViewUrl?: string }[] }>)
      .then((found) => found.results?.[0]?.trackViewUrl)
      .catch(() => undefined);
    await Linking.openURL(listing ?? 'itms-apps://apps.apple.com');
  } catch {
    // Nothing on this device opens the store
  }
}

/** Blocks the app when this build is below the API's minimum supported version */
export function VersionGate({ children }: { children: ReactNode }) {
  const styles = useStyles();
  const { data } = useQuery({ ...metaGetAppConfigOptions(), staleTime: 60 * 60 * 1000 });
  const [rejected, setRejected] = useState(false);

  useEffect(() => onUpgradeRequired(() => setRejected(true)), []);

  const blocked = rejected || (!!data && isOlder(APP_VERSION, data.min_supported_version));
  useEffect(() => {
    // The auth flow normally hides the splash; it never mounts while blocked
    if (blocked) SplashScreen.hideAsync();
  }, [blocked]);

  if (blocked) {
    return (
      <View style={styles.container}>
        <Text variant="displayL" align="center" accessibilityRole="header">
          Update required
        </Text>
        {APP_ID ? <Button onPress={() => void openStore()}>Update</Button> : null}
      </View>
    );
  }
  return children;
}

const useStyles = makeStyles(({ colors, space }) => ({
  container: {
    flex: 1,
    backgroundColor: colors.bgCanvas,
    alignItems: 'center',
    justifyContent: 'center',
    padding: space[6],
    gap: space[5],
  },
}));
