/**
 * What the Stats tabs and the deck page share: the state of a set of requests, the
 * no-games state and the small pieces the kit has no component for (a block's title, a ruled
 * panel, a meter).
 */
import { space } from '@podpal/tokens';
import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { makeStyles } from '@/theme';
import { Button, EmptyState, Text, type IconName } from '@/ui';

/** Some lists give a player's letter where a picture's address belongs; only an address is tried as a picture. */
const ADDRESS = /^(https?:|data:|file:|blob:|content:|asset:|\/)/i;

/** A player's photo from a stats answer, for `Avatar`'s `src`. */
export function photo(avatar: string | null | undefined): string | null {
  return avatar && ADDRESS.test(avatar) ? avatar : null;
}

/** What a set of requests has to show: nothing yet, nothing at all, or their answers. */
export function loadState(queries: readonly { data: unknown; isError: boolean }[]): 'loading' | 'failed' | 'ready' {
  // An answer kept from before still shows when asking again fails (offline)
  const missing = queries.filter((query) => query.data === undefined);
  if (missing.length === 0) return 'ready';
  return missing.some((query) => query.isError) ? 'failed' : 'loading';
}

/** The room a state keeps above it on a Stats tab or the deck page. */
export const STATE_GAP = { marginTop: space[5] } as const;

/** Nothing to count yet: the way to a game. */
export function NoGames({ icon = 'd20', title = 'No games yet', style }: { icon?: IconName; title?: string; style?: StyleProp<ViewStyle> }) {
  const styles = useStyles();
  return (
    <EmptyState icon={icon} title={title} style={[styles.state, style]}>
      <Button size="s" href={{ pathname: '/tracker', params: { mode: 'new' } }}>
        New game
      </Button>
    </EmptyState>
  );
}

/** A block's title, with an optional quiet note at the end of the line. */
export function StatsTitle({ children, aside, style }: { children: string; aside?: string; style?: StyleProp<ViewStyle> }) {
  const styles = useStyles();
  return (
    <View style={[styles.title, style]}>
      <Text variant="displayS" accessibilityRole="header" numberOfLines={1} style={styles.titleText}>
        {children}
      </Text>
      {aside ? (
        <Text variant="caption" color="textTertiary">
          {aside}
        </Text>
      ) : null}
    </View>
  );
}

/** A block ruled off from the one above. */
export function Panel({ title, children }: { title: string; children: ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.panel}>
      <StatsTitle>{title}</StatsTitle>
      {children}
    </View>
  );
}

/** A thin meter: a share of a whole, 0 to 1. */
export function Meter({ share, tone = 'accent', label, style }: { share: number; tone?: 'accent' | 'loss'; label?: string; style?: StyleProp<ViewStyle> }) {
  const styles = useStyles();
  const filled = Math.min(1, Math.max(0, share));
  return (
    <View
      style={[styles.meter, style]}
      accessible={!!label}
      accessibilityRole={label ? 'progressbar' : undefined}
      accessibilityLabel={label}
      accessibilityValue={label ? { min: 0, max: 100, now: Math.round(filled * 100) } : undefined}
    >
      <View style={[tone === 'loss' ? styles.meterLoss : styles.meterFill, { width: `${Math.round(filled * 100)}%` }]} />
    </View>
  );
}

export interface StackedFigure {
  key: string;
  value: string | number;
  /** The word under the figure. It wraps where the kit's figures cut it short. */
  label: string;
  /** On the line above the figure: a mana symbol. */
  top?: ReactNode;
}

/** The kit's row of figures, for the two places it does not reach: a symbol over the figure, and words that take two lines. */
export function StackedFigures({ items, style }: { items: readonly StackedFigure[]; style?: StyleProp<ViewStyle> }) {
  const styles = useStyles();
  return (
    <View style={[styles.figures, style]}>
      {items.map((item, index) => (
        <View key={item.key} style={[styles.figure, index > 0 && styles.figureRule]} accessible accessibilityLabel={`${item.label}: ${item.value}`}>
          {item.top}
          <Text variant="statL" style={styles.figureValue} numberOfLines={1}>
            {item.value}
          </Text>
          <Text variant="caption" color="textSecondary" style={styles.figureLabel}>
            {item.label}
          </Text>
        </View>
      ))}
    </View>
  );
}

const useStyles = makeStyles(({ colors, space }) => ({
  figures: { flexDirection: 'row' },
  figure: { flex: 1, paddingVertical: space[1] },
  figureRule: { paddingLeft: space[3], borderLeftWidth: 1, borderLeftColor: colors.lineSubtle },
  figureValue: { letterSpacing: -0.26 },
  figureLabel: { marginTop: 6 },
  state: { marginTop: space[5] },
  title: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: space[3], marginBottom: space[3] },
  titleText: { flexShrink: 1 },
  panel: { paddingTop: 20, paddingBottom: 22, borderTopWidth: 1, borderTopColor: colors.lineSubtle },
  meter: { height: 8, borderRadius: 3, backgroundColor: colors.bgSunken, overflow: 'hidden' },
  meterFill: { height: '100%', backgroundColor: colors.accent },
  meterLoss: { height: '100%', backgroundColor: colors.signalLoss, opacity: 0.85 },
}));
