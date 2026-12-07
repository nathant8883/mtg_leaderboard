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
import { fontAssets, ThemeProvider } from '@/theme';
import { PageStack, Toasts } from '@/ui';

SplashScreen.preventAutoHideAsync();
// Sync matches recorded offline on every launch, not just when the unsynced list is open
startQueueAutoSync();

// A page above the tabs that is opened from outside the app still has the tabs under it to go back to
export const unstable_settings = { anchor: '(tabs)' };

/**
 * The root stack: the tabs, and above them the pages that have no tab bar (a game, a deck,
 * a season recap, welcome, the tracker, an event's match). They get the app's header unless
 * they switch it off.
 */
function RootNavigator() {
  const { status } = useAuth();

  useEffect(() => {
    if (status !== 'loading') SplashScreen.hideAsync();
  }, [status]);

  if (status === 'loading') return null;

  return (
    <PageStack home="/" root="(tabs)">
      {/* Named, because the router's own pick of "the first screen left" is not the sign-in screen */}
      <Stack.Protected guard={status === 'signedIn'} redirectTo="/login">
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="games/[matchId]" />
        <Stack.Screen name="deck/[deckId]/index" />
        <Stack.Screen name="deck/[deckId]/edit" />
        <Stack.Screen name="recap/[season]" />
        <Stack.Screen name="welcome" options={{ headerShown: false }} />
        {/* No swipe-back mid-game, as in the tracker */}
        <Stack.Screen name="event-match/[eventId]/[podIndex]" options={{ headerShown: false, gestureEnabled: false, animation: 'fade' }} />
      </Stack.Protected>
      <Stack.Protected guard={status === 'signedOut'} redirectTo="/">
        <Stack.Screen name="login" options={{ headerShown: false }} />
      </Stack.Protected>
      {/* Open to everyone: Quick Play starts from the sign-in screen too */}
      <Stack.Screen name="tracker" options={{ headerShown: false }} />
      <Stack.Screen name="kit" options={{ headerShown: false }} />
    </PageStack>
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
              <Toasts />
            </AuthProvider>
          </VersionGate>
        </ThemeProvider>
      </PersistQueryClientProvider>
    </GestureHandlerRootView>
  );
}
