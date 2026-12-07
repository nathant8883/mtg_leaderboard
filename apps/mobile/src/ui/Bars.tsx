import { View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Polyline } from 'react-native-svg';

import { makeStyles, useTheme } from '@/theme';
import { Avatar } from '@/ui/Avatar';
import { Press, type PressTarget } from '@/ui/internal/Press';
import { elevationStyle } from '@/ui/internal/util';
import { Text } from '@/ui/Text';

export interface WinLossBarProps {
  wins: number;
  losses: number;
  /** Default 6. */
  height?: number;
  /** Set its width here. */
  style?: StyleProp<ViewStyle>;
}

/** A record as a bar: wins in the accent, losses behind. */
export function WinLossBar({ wins, losses, height = 6, style }: WinLossBarProps) {
  const styles = useStyles();
  return (
    <View style={[styles.winLoss, { height }, style]} accessible accessibilityRole="image" accessibilityLabel={`${wins} wins, ${losses} losses`}>
      {wins > 0 ? <View style={[styles.wins, { flex: wins }]} /> : null}
      {losses > 0 || wins === 0 ? <View style={[styles.losses, { flex: losses || 1 }]} /> : null}
    </View>
  );
}

export interface HeadToHeadBarProps {
  /** The left side's count. */
  left: number;
  /** The right side's count. */
  right: number;
  /** The word after each count. Default "wins". */
  word?: string;
  /** The word after a count of one. Default "win", or `word` when `word` is given without it. */
  singular?: string;
  style?: StyleProp<ViewStyle>;
}

/** The word a count takes: "1 win", "2 wins". */
function countWord(count: number, word: string | undefined, singular: string | undefined): string {
  const many = word ?? 'wins';
  return count === 1 ? (singular ?? (word === undefined ? 'win' : many)) : many;
}

/** A split bar with each side's count under its end. The leader is in the accent. */
export function HeadToHeadBar({ left, right, word, singular, style }: HeadToHeadBarProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  const none = left === 0 && right === 0;
  return (
    <View style={style}>
      <View style={styles.h2hBar}>
        {none ? <View style={[styles.h2hPart, { backgroundColor: colors.lineStrong }]} /> : null}
        {left > 0 ? <View style={{ flex: left, backgroundColor: left > right ? colors.accent : colors.textPrimary }} /> : null}
        {right > 0 ? <View style={{ flex: right, backgroundColor: right > left ? colors.accent : colors.textPrimary }} /> : null}
      </View>
      <View style={styles.h2hCounts}>
        {[left, right].map((count, index) => (
          <View key={index} style={styles.h2hCount}>
            <Text style={styles.h2hValue}>{count}</Text>
            <Text variant="caption" color="textSecondary">
              {countWord(count, word, singular)}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/** One end of a head-to-head. */
export interface HeadToHeadSide {
  name: string;
  src?: string | readonly string[] | null;
  me?: boolean;
  wins: number;
}

export interface HeadToHeadProps extends PressTarget {
  left: HeadToHeadSide;
  right: HeadToHeadSide;
  /** Default "wins". */
  word?: string;
  /** The word after a count of one. Default "win", or `word` when `word` is given without it. */
  singular?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

/** A panel with a player at each end and a split bar between. */
export function HeadToHead({ left, right, word, singular, testID, style, ...target }: HeadToHeadProps) {
  const styles = useStyles();
  const { name } = useTheme();
  return (
    <Press
      {...target}
      scale={0.98}
      testID={testID}
      label={`${left.name} ${left.wins} ${countWord(left.wins, word, singular)}, ${right.name} ${right.wins} ${countWord(right.wins, word, singular)}`}
      style={[styles.h2h, elevationStyle(name, 1), style]}
    >
      <Avatar name={left.name} src={left.src} me={left.me} decorative />
      <HeadToHeadBar left={left.wins} right={right.wins} word={word} singular={singular} style={styles.h2hGrow} />
      <Avatar name={right.name} src={right.src} me={right.me} decorative />
    </Press>
  );
}

export interface SparklineProps {
  /** Oldest first. Fewer than two draws nothing. */
  values: readonly number[];
  /** Default 72. */
  width?: number;
  /** Default 16. */
  height?: number;
  /** Default: `gain` when it ends above where it began, otherwise `neutral`. */
  tone?: 'gain' | 'loss' | 'neutral';
  /** Names it for screen readers: "Elo over the season". */
  label?: string;
  style?: StyleProp<ViewStyle>;
}

/** A small line of a figure over time. */
export function Sparkline({ values, width = 72, height = 16, tone, label, style }: SparklineProps) {
  const { colors } = useTheme();
  const stroke = 1.6;
  if (values.length < 2) return <View style={[{ width, height }, style]} />;

  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const usable = height - stroke * 2;
  const points = values
    .map((value, index) => {
      const x = (index / (values.length - 1)) * width;
      // A flat line sits in the middle
      const y = max === min ? height / 2 : stroke + (1 - (value - min) / span) * usable;
      return `${Math.round(x * 100) / 100},${Math.round(y * 100) / 100}`;
    })
    .join(' ');
  const resolved = tone ?? (values[values.length - 1] > values[0] ? 'gain' : 'neutral');
  const color = resolved === 'gain' ? colors.signalGain : resolved === 'loss' ? colors.signalLoss : colors.textTertiary;

  return (
    <View style={style} accessible={!!label} accessibilityRole={label ? 'image' : undefined} accessibilityLabel={label}>
      <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        <Polyline points={points} fill="none" stroke={color} strokeWidth={stroke} />
      </Svg>
    </View>
  );
}

const useStyles = makeStyles(({ colors, radius, space, type }) => ({
  winLoss: { flexDirection: 'row', gap: 2, borderRadius: 2, overflow: 'hidden' },
  wins: { backgroundColor: colors.accent },
  losses: { backgroundColor: colors.lineStrong },
  h2h: { flexDirection: 'row', alignItems: 'center', gap: space[3], padding: 14, backgroundColor: colors.bgSurface, borderRadius: radius.sm },
  h2hGrow: { flex: 1, minWidth: 0 },
  h2hBar: { flexDirection: 'row', gap: 3, height: 8, borderRadius: 3, overflow: 'hidden' },
  h2hPart: { flex: 1 },
  h2hCounts: { flexDirection: 'row', justifyContent: 'space-between', marginTop: space[2] },
  h2hCount: { flexDirection: 'row', alignItems: 'baseline', gap: space[1] },
  h2hValue: { fontFamily: type.statM.fontFamily, fontSize: 20, lineHeight: 22, color: colors.textPrimary, fontVariant: ['tabular-nums'] },
}));
