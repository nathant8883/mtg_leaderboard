import { Tabs } from 'expo-router/js-tabs';

import { usePlayEntry } from '@/components/shell/PlayEntry';
import { usePendingCounts } from '@/features/manage/queries';
import { useTheme } from '@/theme';
import { RouterTabBar, type TabKey } from '@/ui';

/** The folder of each tab. Each holds a stack, so a page pushed inside a tab keeps the bar. */
const ROUTES: Record<TabKey, string> = { pod: '(pod)', stats: 'stats', events: 'events', me: 'me' };

/**
 * The bottom bar, the same on Android and iOS: Pod, Stats, the raised disc, Events, Me.
 * The disc is not a tab: it starts a game (see `usePlayEntry`).
 */
export default function TabsLayout() {
  const { colors } = useTheme();
  const { pendingDecks, pendingInvites } = usePendingCounts();
  const play = usePlayEntry();
  return (
    <>
      <Tabs
        // On a form the keyboard gets the room the bar would take
        screenOptions={{ headerShown: false, tabBarHideOnKeyboard: true, sceneStyle: { backgroundColor: colors.bgCanvas } }}
        tabBar={(props) => <RouterTabBar {...props} routes={ROUTES} onPlay={play.onPlay} />}
      >
        <Tabs.Screen name="(pod)" options={{ title: 'Pod', tabBarBadge: pendingInvites || undefined }} />
        <Tabs.Screen name="stats" options={{ title: 'Stats' }} />
        <Tabs.Screen name="events" options={{ title: 'Events' }} />
        <Tabs.Screen name="me" options={{ title: 'Me', tabBarBadge: pendingDecks || undefined }} />
      </Tabs>
      {play.sheet}
    </>
  );
}
