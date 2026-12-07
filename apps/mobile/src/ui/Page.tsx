import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { makeStyles, useTheme } from '@/theme';
import { IconButton } from '@/ui/Button';
import { Icon, type IconName } from '@/ui/Icon';
import { clamp, elevationStyle } from '@/ui/internal/util';
import { Text } from '@/ui/Text';

export interface TopBarProps {
  /** The page's title. */
  title?: string;
  /** `l` is a page's own big title (default); `m` shares the row with a back arrow. */
  size?: 'l' | 'm';
  /** Draws the back button. */
  onBack?: () => void;
  /** Default "Back". */
  backLabel?: string;
  /** At the start, in place of a title: a chip. */
  leading?: ReactNode;
  /** At the end: chips and icon buttons. */
  actions?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

/** The bar at the top of a page: back, title, actions. */
export function TopBar({ title, size = 'l', onBack, backLabel = 'Back', leading, actions, style }: TopBarProps) {
  const styles = useStyles();
  return (
    <View style={[styles.topBar, style]}>
      <View style={styles.topStart}>
        {onBack ? <IconButton icon="back" label={backLabel} onPress={onBack} /> : null}
        {leading}
        {title ? (
          <Text variant={size === 'm' ? 'displayM' : 'displayL'} accessibilityRole="header" numberOfLines={1} style={styles.topTitle}>
            {title}
          </Text>
        ) : null}
      </View>
      {actions ? <View style={styles.topActions}>{actions}</View> : null}
    </View>
  );
}

export interface SeasonLineProps {
  /** "S1", "Season 1". Leave it out when a heading beside the line already says it. */
  name?: string;
  /** How far through the season today is, 0 to 1. */
  progress: number;
  /** What is left: "26d". */
  left?: string;
  /** The small form under the pod's name. */
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** A season's name, a track filled as far as today, and what is left. */
export function SeasonLine({ name, progress, left, compact = false, style }: SeasonLineProps) {
  const styles = useStyles();
  const filled = clamp(progress, 0, 1);
  return (
    <View
      style={[styles.season, compact && styles.seasonCompact, style]}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={[name ?? 'Season', left ? `${left} left` : null].filter(Boolean).join(', ')}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(filled * 100) }}
    >
      {name ? <Text style={compact ? styles.seasonNameCompact : styles.seasonName}>{name}</Text> : null}
      <View style={[styles.track, compact ? styles.trackCompact : styles.trackFull]}>
        <View style={[styles.trackFill, { width: `${filled * 100}%` }]} />
      </View>
      {left ? <Text style={compact ? styles.seasonLeftCompact : styles.seasonLeft}>{left}</Text> : null}
    </View>
  );
}

export interface EmptyStateProps {
  /** Leave it out for a state that is not about a thing: a request that failed. */
  icon?: IconName;
  title: string;
  /** One small primary button. */
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

/** What a list shows when it has nothing. */
export function EmptyState({ icon, title, children, style }: EmptyStateProps) {
  const styles = useStyles();
  const { colors, name } = useTheme();
  return (
    <View style={[styles.empty, elevationStyle(name, 1), style]}>
      {icon ? <Icon name={icon} size={32} color={colors.textTertiary} /> : null}
      <Text variant="displayS">{title}</Text>
      {children}
    </View>
  );
}

const useStyles = makeStyles(({ colors, radius, space, type }) => ({
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[3], minHeight: 56, paddingTop: 6 },
  topStart: { flexDirection: 'row', alignItems: 'center', gap: space[3], flex: 1, minWidth: 0 },
  topTitle: { flexShrink: 1 },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  season: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  seasonCompact: { gap: space[2] },
  seasonName: { ...type.label, fontFamily: type.title.fontFamily, color: colors.textPrimary },
  seasonNameCompact: { fontFamily: type.displayM.fontFamily, fontSize: 12, lineHeight: 15, color: colors.textSecondary },
  track: { height: 3, borderRadius: 2, overflow: 'hidden', backgroundColor: colors.lineSubtle },
  trackFull: { flex: 1 },
  trackCompact: { width: 92 },
  trackFill: { height: '100%', backgroundColor: colors.accent },
  seasonLeft: { ...type.label, color: colors.textSecondary, fontVariant: ['tabular-nums'] },
  seasonLeftCompact: { fontFamily: type.title.fontFamily, fontSize: 12, lineHeight: 15, color: colors.textTertiary, fontVariant: ['tabular-nums'] },
  empty: {
    alignItems: 'flex-start',
    gap: 14,
    paddingVertical: 28,
    paddingHorizontal: space[5],
    borderRadius: radius.sm,
    backgroundColor: colors.bgSurface,
  },
}));
