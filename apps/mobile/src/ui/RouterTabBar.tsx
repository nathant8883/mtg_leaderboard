import { BottomTabBarHeightCallbackContext, type BottomTabBarProps } from 'expo-router/js-tabs';
import { use, useEffect } from 'react';

import { useTheme } from '@/theme';
import { TAB_KEYS, TabBar, tabBarHeight, type TabBarProps, type TabKey } from '@/ui/TabBar';

export interface RouterTabBarProps extends BottomTabBarProps, Pick<TabBarProps, 'onPlay' | 'playLabel' | 'playDisabled' | 'style'> {
  /** The route name of each tab, as the tabs layout names its screens. */
  routes: Record<TabKey, string>;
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
 * false) leaves its place in the bar empty.
 */
export function RouterTabBar({ state, descriptors, emitter, navigateToTab, insets, routes, counts, ...rest }: RouterTabBarProps) {
  const { size } = useTheme();
  const routeOf = (tab: TabKey) => state.routes.find((route) => route.name === routes[tab]);

  const focused = state.routes[state.index]?.name;
  const active = TAB_KEYS.find((tab) => routes[tab] === focused) ?? null;

  const badges: Partial<Record<TabKey, number>> = {};
  for (const tab of TAB_KEYS) {
    const route = routeOf(tab);
    const badge = counts?.[tab] ?? (route ? Number(descriptors[route.key]?.options.tabBarBadge ?? 0) : 0);
    if (Number.isFinite(badge) && badge > 0) badges[tab] = badge;
  }

  // Screens that ask for the bar's height (useBottomTabBarHeight) get the bar without the disc's rise
  const reportHeight = use(BottomTabBarHeightCallbackContext);
  const height = tabBarHeight(size.tabBar, insets.bottom);
  useEffect(() => {
    reportHeight?.(height);
  }, [reportHeight, height]);

  return (
    <TabBar
      {...rest}
      active={active}
      counts={badges}
      hide={TAB_KEYS.filter((tab) => !routeOf(tab))}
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
