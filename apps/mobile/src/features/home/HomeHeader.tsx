import type { HomeSeasonLine } from '@podpal/core';
import { useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PodAvatar } from '@/features/admin/parts';
import { SeasonSheet } from '@/features/stats/SeasonSelector';
import { makeStyles, useTheme } from '@/theme';
import { Avatar, Icon, Knot, Press, SeasonLine, Text } from '@/ui';

export interface HomeHeaderProps {
  /** The pod, for its picture and the way to its page. Without one the knot stands there. */
  pod?: { id: string; src?: string | null } | null;
  /** The pod's name. */
  name: string;
  /** Opens the pod switcher. */
  onPods: () => void;
  /** How many pod invites are waiting in the switcher. */
  invites?: number;
  season?: HomeSeasonLine | null;
  /** The signed-in player, for the way to Me. */
  me?: { name: string; src: readonly string[] } | null;
}

/**
 * Home's header, the only one in the app: the pod's picture (opens its page), its name (opens the pod switcher),
 * the season line (opens the season picker, with the way to the Seasons list) and your face (goes to Me). It stays at the top while the
 * page scrolls under it.
 */
export function HomeHeader({ pod, name, onPods, invites = 0, season, me }: HomeHeaderProps) {
  const styles = useStyles();
  const { colors, space } = useTheme();
  const insets = useSafeAreaInsets();
  const [seasonOpen, setSeasonOpen] = useState(false);

  const seasonLabel = season
    ? season.daysLeft != null
      ? `Season: ${season.name}, ${season.daysLeft} ${season.daysLeft === 1 ? 'day' : 'days'} left`
      : `Season: ${season.name}`
    : undefined;

  return (
    <View style={[styles.head, { paddingTop: Math.max(insets.top, space[3]) }]}>
      <View style={styles.bar}>
        {pod ? (
          <Press scale={0.98} href={{ pathname: '/pod/[podId]', params: { podId: pod.id } }} label="Pod" testID="home-pod" style={styles.me}>
            <PodAvatar name={name} src={pod.src} />
          </Press>
        ) : (
          <Knot size={38} />
        )}
        <View style={styles.main}>
          <Press
        scale={0.98}
            onPress={onPods}
            label={invites > 0 ? `${name}. Pods, ${invites} ${invites === 1 ? 'invite' : 'invites'}` : `${name}. Pods`}
            hitSlop={8}
            testID="home-pods"
            style={styles.pod}
          >
            <Text style={styles.name} numberOfLines={1} accessibilityRole="header">
              {name}
            </Text>
            <View>
              <Icon name="chevron" size={16} color={colors.textTertiary} />
              {invites > 0 ? <View style={styles.dot} /> : null}
            </View>
          </Press>
          {season ? (
            <Press scale={0.98} onPress={() => setSeasonOpen(true)} label={seasonLabel} hitSlop={8} testID="home-season" style={styles.season}>
              <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                <SeasonLine compact name={season.name} progress={season.progress} left={season.left ?? undefined} />
              </View>
            </Press>
          ) : null}
        </View>
        {me ? (
          <Press scale={0.98} href="/me" label="Me" testID="home-me" style={styles.me}>
            <Avatar name={me.name} src={me.src} me decorative />
          </Press>
        ) : null}
      </View>
      <SeasonSheet open={seasonOpen} onClose={() => setSeasonOpen(false)} seasonsLink />
    </View>
  );
}

const useStyles = makeStyles(({ colors, space, type }) => ({
  head: {
    paddingHorizontal: space.gutter,
    paddingBottom: space[3],
    backgroundColor: colors.bgSurface,
    borderBottomWidth: 1,
    borderBottomColor: colors.lineSubtle,
  },
  bar: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: 48 },
  main: { flex: 1, minWidth: 0, alignItems: 'flex-start' },
  pod: { flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: '100%' },
  name: { flexShrink: 1, fontFamily: type.displayM.fontFamily, fontSize: 21, lineHeight: 26, color: colors.textPrimary },
  // Invites are waiting in the sheet: a light on the chevron, so the name keeps its room
  dot: {
    position: 'absolute',
    top: -5,
    right: -7,
    width: space[3],
    height: space[3],
    borderRadius: space[3] / 2,
    backgroundColor: colors.accent,
    borderWidth: 2,
    borderColor: colors.bgSurface,
  },
  season: { marginTop: space[1] },
  me: { borderRadius: 999 },
}));
