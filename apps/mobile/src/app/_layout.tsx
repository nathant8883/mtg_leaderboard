import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { useFonts } from 'expo-font';
import { Stack, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import * as Updates from 'expo-updates';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { UpdatePrompt } from '@/components/shell/UpdatePrompt';
import { VersionGate } from '@/components/VersionGate';
import { useJoinLink } from '@/features/join/useJoinLink';
import { Launch } from '@/features/launch/Launch';
import { LaunchStage, LoadingScreen } from '@/features/launch/LoadingScreen';
import { usePush } from '@/features/nights/push';
import { CACHE_MAX_AGE, queryClient, queryPersister } from '@/lib/api';
import { AuthProvider, useAuth } from '@/lib/auth/AuthProvider';
import { APP_VERSION } from '@/lib/config';
import { startQueueAutoSync } from '@/lib/offlineQueue';
import { fontAssets, ThemeProvider } from '@/theme';
import { PageStack, Toasts } from '@/ui';

/** Toasts sit above the tab bar where there is one, and near the screen's edge on the pages above the tabs (the tracker, a game, a deck). */
function AppToasts() {
  const [first] = useSegments();
  return <Toasts offset={first === '(tabs)' ? undefined : 16} />;
}

// The splash stays until the loading screen has drawn the same knot under it (features/launch)
SplashScreen.preventAutoHideAsync();
// Sync matches recorded offline on every launch, not just when the unsynced list is open
startQueueAutoSync();

// A page above the tabs that is opened from outside the app still has the tabs under it to go back to
export const unstable_settings = { anchor: '(tabs)' };

/**
 * The root stack: the tabs, and above them the pages that have no tab bar (a game, a deck,
 * a season recap, the tracker, an event's match). They get the app's header unless
 * they switch it off.
 */
function RootNavigator() {
  const { status, player } = useAuth();
  usePush(status === 'signedIn', player?.id);
  useJoinLink(status === 'signedIn');

  // The loading screen is over this until the session is known
  if (status === 'loading') return null;

  return (
    <PageStack home="/" root="(tabs)">
      {/* Named, because the router's own pick of "the first screen left" is not the sign-in screen */}
      <Stack.Protected guard={status === 'signedIn'} redirectTo="/login">
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="games/[matchId]" />
        <Stack.Screen name="deck/[deckId]/index" />
        <Stack.Screen name="deck/[deckId]/edit" />
        <Stack.Screen name="deck/[deckId]/die" />
        <Stack.Screen name="recap/[season]" />
        <Stack.Screen name="admin" options={{ headerShown: false }} />
        <Stack.Screen name="link/discord" options={{ title: 'Discord' }} />
        <Stack.Screen name="learn" options={{ headerShown: false }} />
        {/* No swipe-back mid-game, and in at once, as the tracker */}
        <Stack.Screen name="event-match/[eventId]/[podIndex]" options={{ headerShown: false, gestureEnabled: false, animation: 'none', scrollEdgeEffects: NO_EDGE_EFFECTS }} />
      </Stack.Protected>
      <Stack.Protected guard={status === 'signedOut'} redirectTo="/">
        <Stack.Screen name="login" options={{ headerShown: false }} />
      </Stack.Protected>
      {/* Open to everyone: Quick Play starts from the sign-in screen too. It comes in at once: the phone
          turns only after a screen change ends (see useLandscapeScreen), and a fade into its blank
          screen only held the turn back. */}
      <Stack.Screen name="tracker" options={{ headerShown: false, animation: 'none' }} />
      {/* Keeps the code of a join link, signed in or not */}
      <Stack.Screen name="join/[code]" options={{ headerShown: false, animation: 'none' }} />
      <Stack.Screen name="kit" options={{ headerShown: false }} />
    </PageStack>
  );
}

/** An event game's pickers, as the tracker's: no iOS 26 edge blur (see tracker/_layout) */
const NO_EDGE_EFFECTS = { top: 'hidden', bottom: 'hidden', left: 'hidden', right: 'hidden' } as const;

// The saved API cache is thrown away with a new build or a new update: an update can change what an
// answer holds without changing the app's version
const CACHE_BUSTER = `${APP_VERSION}:${Updates.updateId ?? 'embedded'}`;

export default function RootLayout() {
  // Embedded in Android and iOS builds (app.json), loaded here everywhere else. The loading screen plays meanwhile.
  const [fontsLoaded, fontsError] = useFonts(fontAssets);
  const fontsReady = fontsLoaded || !!fontsError;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <PersistQueryClientProvider
        client={queryClient}
        persistOptions={{ persister: queryPersister, maxAge: CACHE_MAX_AGE, buster: CACHE_BUSTER }}
      >
        <ThemeProvider>
          {fontsReady ? (
            <VersionGate>
              <AuthProvider>
                <LaunchStage>
                  <RootNavigator />
                </LaunchStage>
                <AppToasts />
                <UpdatePrompt />
                <Launch />
              </AuthProvider>
            </VersionGate>
          ) : (
            <LoadingScreen wordmark={false} />
          )}
        </ThemeProvider>
      </PersistQueryClientProvider>
    </GestureHandlerRootView>
  );
}
