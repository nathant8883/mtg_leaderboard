import { rarityForPlace, type Rarity } from '@podpal/core';
import type { ReactNode } from 'react';
import { View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';

import { makeStyles, useTheme } from '@/theme';
import type { ManaColors } from '@/ui/helpers';
import { Icon, type IconName } from '@/ui/Icon';
import { Press, type PressTarget } from '@/ui/internal/Press';
import { alpha, artShade, onArt } from '@/ui/internal/util';
import { Gem, ManaPips } from '@/ui/Mana';
import { Text } from '@/ui/Text';

export interface ChipProps extends PressTarget {
  /** The chip's words. */
  children?: ReactNode;
  /** The chosen filter. */
  on?: boolean;
  /** `accent` for a title such as Kingmaker. */
  variant?: 'default' | 'accent';
  /** An icon before the words. */
  icon?: IconName;
  /** An icon after the words: the chevron of a picker. */
  iconAfter?: IconName;
  /** A rarity gem before the words. */
  gem?: Rarity;
  /** Mana symbols before the words. */
  pips?: ManaColors;
  /** Something of your own before the words: a set's symbol. */
  leading?: ReactNode;
  /** Something of your own after the words: a remove button. */
  trailing?: ReactNode;
  accessibilityLabel?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
  /** The words' style, for the rare chip whose words carry more weight (a tier's letter). */
  labelStyle?: StyleProp<TextStyle>;
}

/** A small label, filter or picker. */
export function Chip({ children, on = false, variant = 'default', icon, iconAfter, gem, pips, leading, trailing, accessibilityLabel, testID, style, labelStyle, ...target }: ChipProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  const ink = on ? colors.actionPrimaryFg : variant === 'accent' ? colors.accent : colors.textSecondary;
  const pressable = !!(target.onPress || target.href);
  return (
    <Press
      {...target}
      scale={0.98}
      label={accessibilityLabel}
      state={pressable ? { selected: on } : undefined}
      testID={testID}
      hitSlop={8}
      style={[styles.chip, on ? styles.on : variant === 'accent' && styles.accent, style]}
    >
      {icon ? <Icon name={icon} size={14} color={ink} /> : null}
      {gem ? <Gem rarity={gem} /> : null}
      {pips ? <ManaPips colors={pips} /> : null}
      {leading}
      {children != null ? (
        <Text variant="label" style={[{ color: ink }, labelStyle]} numberOfLines={1}>
          {children}
        </Text>
      ) : null}
      {iconAfter ? <Icon name={iconAfter} size={14} color={ink} /> : null}
      {trailing}
    </Press>
  );
}

export interface PlaceChipProps {
  /** 1 for first. */
  place: number;
  /** Default: by place (mythic, rare, uncommon, then common). */
  rarity?: Rarity;
  style?: StyleProp<ViewStyle>;
}

/** A place on commander art: a gem and the number. `DeckTile` draws its own. */
export function PlaceChip({ place, rarity, style }: PlaceChipProps) {
  const styles = useStyles();
  return (
    <View style={[styles.place, style]} accessible accessibilityLabel={`Place ${place}`}>
      <Gem rarity={rarity ?? rarityForPlace(place)} />
      <Text style={styles.placeText}>{place}</Text>
    </View>
  );
}

const useStyles = makeStyles(({ colors, radius, type }) => ({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 28,
    paddingHorizontal: 10,
    borderRadius: radius.xs,
    backgroundColor: colors.bgRaised,
  },
  on: { backgroundColor: colors.actionPrimaryBg },
  accent: { backgroundColor: colors.accentSoft },
  place: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 22,
    paddingHorizontal: 7,
    borderRadius: radius.xs,
    backgroundColor: alpha(artShade, 0.72),
  },
  placeText: { fontFamily: type.title.fontFamily, fontSize: 12, lineHeight: 15, color: onArt, fontVariant: ['tabular-nums'] },
}));
