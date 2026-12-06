import { metaGetAppConfigOptions } from '@podpal/api-client/query';
import { legacyColors as colors, legacySpacing as spacing } from '@podpal/tokens';
import { useQuery } from '@tanstack/react-query';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui';
import { onUpgradeRequired } from '@/lib/api';
import { APP_VERSION } from '@/lib/config';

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

/** Blocks the app when this build is below the API's minimum supported version */
export function VersionGate({ children }: { children: ReactNode }) {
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
        <AppText variant="title">Update required</AppText>
        <AppText variant="muted">Install the latest Pod Pal from the store to keep playing.</AppText>
      </View>
    );
  }
  return children;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    gap: spacing.md,
  },
});
