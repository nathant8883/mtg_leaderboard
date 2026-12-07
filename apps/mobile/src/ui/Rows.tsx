import { rarityForPlace } from '@podpal/core';
import { Children, Fragment, type ReactNode } from 'react';
import { View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';

import { makeStyles, useTheme } from '@/theme';
import { Icon } from '@/ui/Icon';
import { Press, type PressTarget } from '@/ui/internal/Press';
import { elevationStyle, signed } from '@/ui/internal/util';
import { rarityColor } from '@/ui/Mana';
import { Text } from '@/ui/Text';

export interface GroupProps {
  /** `Row`s (or anything else): a hairline is drawn between each two. */
  children: ReactNode;
  /** Square top corners: under a podium. */
  attached?: boolean;
  /** No surface, no corners: rows straight on a sheet or the page. */
  plain?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** The list container. Rows inside are divided by hairlines. */
export function Group({ children, attached = false, plain = false, style }: GroupProps) {
  const styles = useStyles();
  const { name } = useTheme();
  return (
    <View style={[!plain && styles.group, !plain && elevationStyle(name, 1), attached && styles.attached, style]}>
      {Children.toArray(children).map((child, index) => (
        <Fragment key={(child as { key?: string | null }).key ?? index}>
          {index > 0 ? <View style={[styles.hairline, plain && styles.hairlinePlain]} /> : null}
          {child}
        </Fragment>
      ))}
    </View>
  );
}

export interface RankProps {
  /** 1 for first. */
  place: number;
  /** `rank` colours 1 to 3 by rarity; `place` is the larger numeral of a game's finishing order, first in the accent. */
  variant?: 'rank' | 'place';
  style?: StyleProp<TextStyle>;
}

/** The number at the head of a row. */
export function Rank({ place, variant = 'rank', style }: RankProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  const color =
    variant === 'place' ? (place === 1 ? colors.accent : colors.textTertiary) : place >= 1 && place <= 3 ? rarityColor(colors, rarityForPlace(place)) : colors.textTertiary;
  return <Text style={[variant === 'place' ? styles.place : styles.rank, { color }, style]}>{place}</Text>;
}

export interface EloDeltaProps {
  /** The change. Null or undefined draws nothing. */
  value: number | null | undefined;
  style?: StyleProp<TextStyle>;
}

/** A signed change in the gain or loss colour: +15, −8. */
export function EloDelta({ value, style }: EloDeltaProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  if (value == null) return null;
  // Whole points, as the web kit writes them
  const rounded = Math.round(value) || 0;
  const color = rounded > 0 ? colors.signalGain : rounded < 0 ? colors.signalLoss : colors.textTertiary;
  return (
    <Text style={[styles.delta, { color }, style]} accessibilityLabel={`${rounded > 0 ? 'up' : rounded < 0 ? 'down' : 'no change'} ${Math.abs(rounded)}`}>
      {signed(rounded)}
    </Text>
  );
}

export interface EloProps {
  /** A rating, or any figure that ends a row (event points). */
  value: number | string;
  /** Its change, drawn under it. */
  delta?: number | null;
  /** `l` 22 (default), `m` 19, `s` 17, or any size. */
  size?: 'l' | 'm' | 's' | number;
  style?: StyleProp<ViewStyle>;
}

/** A rating in condensed numerals with its change under it: the end of a row. */
export function Elo({ value, delta, size = 'l', style }: EloProps) {
  const styles = useStyles();
  const fontSize = size === 'l' ? 22 : size === 'm' ? 19 : size === 's' ? 17 : size;
  return (
    <View style={[styles.trail, style]}>
      <Text style={[styles.elo, { fontSize, lineHeight: fontSize }]}>{typeof value === 'number' ? Math.round(value) : value}</Text>
      <EloDelta value={delta} />
    </View>
  );
}

export interface RowProps extends PressTarget {
  /** A rank number at the head. */
  rank?: number;
  rankVariant?: RankProps['variant'];
  /** An avatar, an art thumb, an icon. */
  leading?: ReactNode;
  title?: string;
  /** The line under the title. */
  sub?: string;
  /** A lighter title: settings rows. */
  plain?: boolean;
  /** The title is a card's name, in the display face. */
  card?: boolean;
  /** At the end: an `Elo`, pips, a caption. */
  trailing?: ReactNode;
  /** Quiet text at the end, before the chevron. */
  value?: string | number;
  chevron?: boolean;
  /** In place of the title and sub line. */
  children?: ReactNode;
  /** No side padding: rows on a sheet. */
  flush?: boolean;
  /** Default 60. */
  minHeight?: number;
  accessibilityLabel?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

/** One line of a group. */
export function Row({
  rank,
  rankVariant,
  leading,
  title,
  sub,
  plain = false,
  card = false,
  trailing,
  value,
  chevron = false,
  children,
  flush = false,
  minHeight = 60,
  accessibilityLabel,
  testID,
  style,
  ...target
}: RowProps) {
  const styles = useStyles();
  const { colors, size } = useTheme();
  return (
    <Press
      {...target}
      focusRing="inside"
      label={accessibilityLabel}
      testID={testID}
      style={[styles.row, { minHeight }, flush && styles.flush, style]}
      pressedStyle={styles.rowPressed}
      disabledStyle={styles.disabled}
    >
      {rank != null ? <Rank place={rank} variant={rankVariant} /> : null}
      {leading}
      <View style={styles.grow}>
        {children ?? (
          <>
            {title != null ? (
              <Text variant="title" style={[plain && styles.titlePlain, card && styles.titleCard]} numberOfLines={1}>
                {title}
              </Text>
            ) : null}
            {sub != null ? (
              <Text variant="bodyS" color="textSecondary" numberOfLines={1}>
                {sub}
              </Text>
            ) : null}
          </>
        )}
      </View>
      {trailing}
      {value != null ? (
        <Text variant="bodyS" color="textSecondary" tabular>
          {value}
        </Text>
      ) : null}
      {chevron ? <Icon name="next" size={size.iconS} color={colors.textTertiary} /> : null}
    </Press>
  );
}

/** A section's link: words, or a chevron when there are none. */
export interface SectionLink extends PressTarget {
  label?: string;
  /** Its name for screen readers when it is only a chevron. */
  accessibilityLabel?: string;
}

export interface SectionHeadProps {
  title: string;
  link?: SectionLink;
  /** In place of a link: a figure with its word, a date. A string is set as a label. */
  aside?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

/** A section's title with its link. */
export function SectionHead({ title, link, aside, style }: SectionHeadProps) {
  const styles = useStyles();
  const { colors, size } = useTheme();
  return (
    <View style={[styles.sectionHead, style]}>
      <Text variant="displayS" accessibilityRole="header" style={styles.sectionTitle} numberOfLines={1}>
        {title}
      </Text>
      {typeof aside === 'string' ? (
        <Text variant="label" color="textSecondary" tabular>
          {aside}
        </Text>
      ) : (
        aside
      )}
      {link ? (
        <Press
          onPress={link.onPress}
          onLongPress={link.onLongPress}
          href={link.href}
          disabled={link.disabled}
          label={link.accessibilityLabel ?? link.label ?? title}
          hitSlop={12}
          style={styles.sectionLink}
        >
          {link.label ? (
            <Text variant="label" color="textSecondary">
              {link.label}
            </Text>
          ) : (
            <Icon name="next" size={size.iconS} color={colors.textSecondary} />
          )}
        </Press>
      ) : null}
    </View>
  );
}

export interface SectionProps {
  /** Draws a `SectionHead`. */
  title?: string;
  link?: SectionLink;
  aside?: ReactNode;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}

/** A block of a page, spaced from the one above. */
export function Section({ title, link, aside, children, style }: SectionProps) {
  const styles = useStyles();
  return (
    <View style={[styles.section, style]}>
      {title ? <SectionHead title={title} link={link} aside={aside} /> : null}
      {children}
    </View>
  );
}

const useStyles = makeStyles(({ colors, radius, space, type }) => ({
  group: { backgroundColor: colors.bgSurface, borderRadius: radius.sm, overflow: 'hidden' },
  attached: { borderTopLeftRadius: 0, borderTopRightRadius: 0 },
  hairline: { height: 1, marginLeft: space[4], marginBottom: -1, backgroundColor: colors.lineSubtle, zIndex: 1 },
  hairlinePlain: { marginLeft: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingVertical: 10, paddingHorizontal: space[4] },
  rowPressed: { backgroundColor: colors.bgRaised },
  flush: { paddingHorizontal: 0 },
  disabled: { opacity: 0.38 },
  grow: { flex: 1, minWidth: 0 },
  titlePlain: { fontFamily: type.label.fontFamily },
  titleCard: { fontFamily: type.displayM.fontFamily, fontSize: 16, lineHeight: 20 },
  rank: { width: 16, textAlign: 'center', fontFamily: type.statS.fontFamily, fontSize: 15, lineHeight: 18, fontVariant: ['tabular-nums'] },
  place: { width: 22, textAlign: 'center', fontFamily: type.displayM.fontFamily, fontSize: 20, lineHeight: 24 },
  trail: { alignItems: 'flex-end' },
  elo: { fontFamily: type.statM.fontFamily, letterSpacing: -0.2, color: colors.textPrimary, fontVariant: ['tabular-nums'] },
  delta: { fontFamily: type.title.fontFamily, fontSize: 13, lineHeight: 14, fontVariant: ['tabular-nums'] },
  section: { marginTop: 28 },
  sectionHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: space[3], marginBottom: space[3] },
  sectionTitle: { flexShrink: 1 },
  sectionLink: { flexDirection: 'row', alignItems: 'center' },
}));
