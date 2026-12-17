import { BottomTabBarHeightCallbackContext, type BottomTabBarProps } from 'expo-router/js-tabs';
import { use, useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';

import { useTheme } from '@/theme';
import { TabBar, tabBarHeight, type TabBarProps, type TabKey } from '@/ui/TabBar';

/** The order tabs are drawn in, of those `routes` names. */
const ORDER: readonly TabKey[] = ['everyone', 'pod', 'stats', 'events', 'me'];

export interface RouterTabBarProps extends BottomTabBarProps, Pick<TabBarProps, 'onPlay' | 'onPlayLongPress' | 'playLabel' | 'playDisabled' | 'style'> {
  /** The route name of each tab the bar has, as the tabs layout names its screens. A tab left out is not drawn. */
  routes: Partial<Record<TabKey, string>>;
  /** Numbers on the tabs. A tab without one here takes its screen's `tabBarBadge` option. */
  counts?: TabBarProps['counts'];
}

/**
 * `TabBar` wired to expo-router's JS tabs. Hand it to the layout:
 *
 *   <Tabs tabBar={(props) => <RouterTabBar {...props} routes={ROUTES} onPlay={play} />}>
 *
 * A tab press emits `tabPress` and moves to the tab unless a listener prevents it, as the
 * stock bar does. A route missing from the navigator (a `Tabs.Protected` guard that is
 * false) leaves its place in the bar empty. With `tabBarHideOnKeyboard` on the focused
 * screen the bar steps aside while the keyboard is up, as the stock bar does.
 */
export function RouterTabBar({ state, descriptors, emitter, navigateToTab, insets, routes, counts, ...rest }: RouterTabBarProps) {
  const { size } = useTheme();
  const tabs = ORDER.filter((tab) => routes[tab] != null);
  const routeOf = (tab: TabKey) => state.routes.find((route) => route.name === routes[tab]);

  const focused = state.routes[state.index]?.name;
  const active = tabs.find((tab) => routes[tab] === focused) ?? null;

  const badges: Partial<Record<TabKey, number>> = {};
  for (const tab of tabs) {
    const route = routeOf(tab);
    const badge = counts?.[tab] ?? (route ? Number(descriptors[route.key]?.options.tabBarBadge ?? 0) : 0);
    if (Number.isFinite(badge) && badge > 0) badges[tab] = badge;
  }

  const focusedKey = state.routes[state.index]?.key;
  const keyboardUp = useKeyboardUp();
  const hidden = keyboardUp && !!focusedKey && !!descriptors[focusedKey]?.options.tabBarHideOnKeyboard;

  // Screens that ask for the bar's height (useBottomTabBarHeight) get the bar without the disc's rise
  const reportHeight = use(BottomTabBarHeightCallbackContext);
  const height = hidden ? 0 : tabBarHeight(size.tabBar, insets.bottom);
  useEffect(() => {
    reportHeight?.(height);
  }, [reportHeight, height]);

  if (hidden) return null;

  return (
    <TabBar
      {...rest}
      tabs={tabs}
      active={active}
      counts={badges}
      hide={tabs.filter((tab) => !routeOf(tab))}
      safeAreaBottom={insets.bottom}
      onSelect={(tab) => {
        const route = routeOf(tab);
        if (!route) return;
        const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
        if (tab !== active && !event.defaultPrevented) navigateToTab(route.key);
      }}
      onLongPress={(tab) => {
        const route = routeOf(tab);
        if (route) emitter.emit({ type: 'tabLongPress', target: route.key });
      }}
    />
  );
}

/** True while the keyboard is up. Android only reports it once it is; iOS says so as it starts to move. */
function useKeyboardUp(): boolean {
  const [up, setUp] = useState(false);
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', () => setUp(true));
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setUp(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return up;
}
