import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { VersionGate } from '@/components/VersionGate';
import { CACHE_MAX_AGE, queryClient, queryPersister } from '@/lib/api';
import { AuthProvider, useAuth } from '@/lib/auth/AuthProvider';
import { APP_VERSION } from '@/lib/config';
import { startQueueAutoSync } from '@/lib/offlineQueue';
import { fontAssets, ThemeProvider, useTheme } from '@/theme';

SplashScreen.preventAutoHideAsync();
// Sync matches recorded offline on every launch, not just when the Track tab opens
startQueueAutoSync();

function RootNavigator() {
  const { status } = useAuth();
  const { colors } = useTheme();

  useEffect(() => {
    if (status !== 'loading') SplashScreen.hideAsync();
  }, [status]);

  if (status === 'loading') return null;

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bgCanvas } }}>
      <Stack.Protected guard={status === 'signedIn'}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="(stats)" />
        <Stack.Screen name="(dynamics)" />
        <Stack.Screen name="(manage)" />
        <Stack.Screen name="(events)" />
      </Stack.Protected>
      <Stack.Protected guard={status === 'signedOut'}>
        <Stack.Screen name="login" />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  // Embedded in Android and iOS builds (app.json), loaded here everywhere else. The splash stays up meanwhile.
  const [fontsLoaded, fontsError] = useFonts(fontAssets);
  if (!fontsLoaded && !fontsError) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <PersistQueryClientProvider
        client={queryClient}
        persistOptions={{ persister: queryPersister, maxAge: CACHE_MAX_AGE, buster: APP_VERSION }}
      >
        <ThemeProvider>
          <VersionGate>
            <AuthProvider>
              <RootNavigator />
            </AuthProvider>
          </VersionGate>
        </ThemeProvider>
      </PersistQueryClientProvider>
    </GestureHandlerRootView>
  );
}
