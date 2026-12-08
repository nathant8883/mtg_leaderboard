import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { makeStyles, useTheme } from '@/theme';
import { Icon, type IconName } from '@/ui/Icon';
import { Press } from '@/ui/internal/Press';
import { Text } from '@/ui/Text';

/** One figure of a row: the number and the word that says what it is. */
export interface Figure {
  value: string | number;
  /** The word under the figure. Every figure has one. */
  label: string;
  /** Before the figure, on its line: a mana symbol. */
  lead?: ReactNode;
  /** Between the figure and its word: a bracket gauge, a small bar. */
  extra?: ReactNode;
  /** Smaller, after the figure on its line: a record's win rate, "(35%)". */
  after?: string;
  /** List key. Default: the label. */
  key?: string;
  /** Makes the figure a button. */
  onPress?: () => void;
}

export interface FiguresProps {
  /** Two, three or four figures. */
  items: readonly Figure[];
  /** Default: one column per figure. */
  columns?: number;
  style?: StyleProp<ViewStyle>;
}

/** A row of figures in condensed numerals, each with its word under it. */
export function Figures({ items, columns, style }: FiguresProps) {
  const styles = useStyles();
  const width = `${100 / (columns ?? items.length)}%` as const;
  return (
    <View style={[styles.figures, style]}>
      {items.map((item, index) => {
        const label = `${item.label}: ${item.value}${item.after ? ` ${item.after}` : ''}`;
        const body = (
          <>
            <View style={styles.figureLine}>
              {item.lead}
              <Text variant="statL" style={styles.figureValue} numberOfLines={1}>
                {item.value}
                {item.after ? (
                  <Text variant="statS" color="textSecondary">
                    {` ${item.after}`}
                  </Text>
                ) : null}
              </Text>
            </View>
            {item.extra}
            <Text variant="caption" color="textSecondary" style={styles.figureLabel} numberOfLines={1}>
              {item.label}
            </Text>
          </>
        );
        const look = [styles.figure, { width }, index > 0 && styles.figureRule];
        return item.onPress ? (
          <Press key={item.key ?? item.label} onPress={item.onPress} label={label} style={look} scale={0.98}>
            {body}
          </Press>
        ) : (
          <View key={item.key ?? item.label} style={look} accessible accessibilityLabel={label}>
            {body}
          </View>
        );
      })}
    </View>
  );
}

/** One figure in a line: led by an icon, followed by its word, or both. */
export interface IconFigure {
  value: string | number;
  /** The word after the figure: "wins", "Elo". */
  word?: string;
  /** The icon before the figure. */
  icon?: IconName;
  /** The icon in the accent (the wins of a record). */
  accent?: boolean;
  /** Names the figure for screen readers when it has an icon and no word. */
  accessibilityLabel?: string;
  /** List key. Default: the word, the icon or the position. */
  key?: string;
}

export interface IconFiguresProps {
  items: readonly IconFigure[];
  /** `m` is 20 (default), `s` 15. */
  size?: 'm' | 's';
  style?: StyleProp<ViewStyle>;
}

/** Figures in a line, each led by an icon or followed by its word. */
export function IconFigures({ items, size = 'm', style }: IconFiguresProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  const small = size === 's';
  return (
    <View style={[styles.iconFigures, small && styles.iconFiguresSmall, style]}>
      {items.map((item, index) => (
        <View
          key={item.key ?? item.word ?? item.icon ?? index}
          style={styles.iconFigure}
          accessible
          accessibilityLabel={item.accessibilityLabel ?? [item.value, item.word].filter((part) => part != null).join(' ')}
        >
          {item.icon ? <Icon name={item.icon} size={small ? 16 : 18} color={item.accent ? colors.accent : colors.textTertiary} /> : null}
          <Text style={small ? styles.iconValueSmall : styles.iconValue}>{item.value}</Text>
          {item.word ? (
            <Text variant="label" color="textSecondary" style={styles.iconWord}>
              {item.word}
            </Text>
          ) : null}
        </View>
      ))}
    </View>
  );
}

const useStyles = makeStyles(({ colors, space, type }) => ({
  figures: { flexDirection: 'row', flexWrap: 'wrap' },
  figure: { paddingVertical: space[1] },
  figureRule: { paddingLeft: space[3], borderLeftWidth: 1, borderLeftColor: colors.lineSubtle },
  figureLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  figureValue: { flexShrink: 1, letterSpacing: -0.26 },
  figureLabel: { marginTop: 6 },
  iconFigures: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 18, rowGap: space[2] },
  iconFiguresSmall: { columnGap: space[4] },
  iconFigure: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  iconValue: { fontFamily: type.statM.fontFamily, fontSize: 20, lineHeight: 22, color: colors.textPrimary, fontVariant: ['tabular-nums'] },
  iconValueSmall: { fontFamily: type.statM.fontFamily, fontSize: 15, lineHeight: 18, color: colors.textPrimary, fontVariant: ['tabular-nums'] },
  iconWord: { marginLeft: 1 },
}));
