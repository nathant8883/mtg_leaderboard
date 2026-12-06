import { legacyColors as colors } from '@podpal/tokens';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { VersionGate } from '@/components/VersionGate';
import { CACHE_MAX_AGE, queryClient, queryPersister } from '@/lib/api';
import { AuthProvider, useAuth } from '@/lib/auth/AuthProvider';
import { APP_VERSION } from '@/lib/config';
import { startQueueAutoSync } from '@/lib/offlineQueue';

SplashScreen.preventAutoHideAsync();
// Sync matches recorded offline on every launch, not just when the Track tab opens
startQueueAutoSync();

const theme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: colors.background,
    card: colors.surface,
    border: colors.border,
    primary: colors.primary,
    text: colors.text,
  },
};

function RootNavigator() {
  const { status } = useAuth();

  useEffect(() => {
    if (status !== 'loading') SplashScreen.hideAsync();
  }, [status]);

  if (status === 'loading') return null;

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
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
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <PersistQueryClientProvider
        client={queryClient}
        persistOptions={{ persister: queryPersister, maxAge: CACHE_MAX_AGE, buster: APP_VERSION }}
      >
        <ThemeProvider value={theme}>
          <StatusBar style="light" />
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
