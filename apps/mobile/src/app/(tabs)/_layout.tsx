import { Tabs } from 'expo-router/js-tabs';
import { useState } from 'react';

import { usePlayEntry } from '@/components/shell/PlayEntry';
import { PodCodeSheet, useHasPodCode } from '@/features/manage/pods/PodCode';
import { usePendingCounts } from '@/features/manage/queries';
import { holdTickHaptic } from '@/features/tracker/haptics';
import { useAuth } from '@/lib/auth/AuthProvider';
import { useTheme } from '@/theme';
import { RouterTabBar, type TabKey } from '@/ui';

/** The folder of each tab. Each holds a stack, so a page pushed inside a tab keeps the bar. */
const ROUTES: Partial<Record<TabKey, string>> = { pod: '(pod)', stats: 'stats', events: 'events', me: 'me' };
/** With no pod, the Pod tab's stack holds Everyone (home sends a player there), and Stats and Events are not drawn. */
const PODLESS_ROUTES: Partial<Record<TabKey, string>> = { everyone: '(pod)', me: 'me' };

/**
 * The bottom bar, the same on Android and iOS: Pod, Stats, the raised disc, Events, Me; with no
 * pod, Everyone, the disc and Me. The disc is not a tab: it starts a game (see `usePlayEntry`),
 * and held down it shows the pod's code.
 */
export default function TabsLayout() {
  const { colors } = useTheme();
  const { player } = useAuth();
  const podless = !!player && !player.current_pod_id;
  const { pendingDecks, pendingInvites } = usePendingCounts();
  const play = usePlayEntry();
  const hasCode = useHasPodCode();
  const [showCode, setShowCode] = useState(false);
  const holdPlay = () => {
    holdTickHaptic();
    setShowCode(true);
  };
  return (
    <>
      <Tabs
        // On a form the keyboard gets the room the bar would take
        screenOptions={{ headerShown: false, tabBarHideOnKeyboard: true, sceneStyle: { backgroundColor: colors.bgCanvas } }}
        tabBar={(props) => <RouterTabBar {...props} routes={podless ? PODLESS_ROUTES : ROUTES} playLabel={podless ? 'Quick game' : undefined} onPlay={play.onPlay} onPlayLongPress={hasCode ? holdPlay : undefined} />}
      >
        {/* Without a pod the invites are on Everyone itself */}
        <Tabs.Screen name="(pod)" options={{ title: 'Pod', tabBarBadge: (!podless && pendingInvites) || undefined }} />
        <Tabs.Screen name="stats" options={{ title: 'Stats' }} />
        <Tabs.Screen name="events" options={{ title: 'Events' }} />
        <Tabs.Screen name="me" options={{ title: 'Me', tabBarBadge: pendingDecks || undefined }} />
      </Tabs>
      {play.sheet}
      <PodCodeSheet open={showCode} onClose={() => setShowCode(false)} />
    </>
  );
}
