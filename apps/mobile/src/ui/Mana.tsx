import { identityColors, type IdentityColor, type Rarity } from '@podpal/core';
import { manaKey, manaSymbols, manaViewBox } from '@podpal/tokens';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { makeStyles, useTheme, type ThemeColors } from '@/theme';
import { manaColorNames, type ManaColors } from '@/ui/helpers';

const ELEMENTS = { path: Path, circle: Circle, rect: Rect } as const;

const RARITY_COLOR: Record<Rarity, keyof ThemeColors> = {
  mythic: 'rarityMythic',
  rare: 'rarityRare',
  uncommon: 'rarityUncommon',
  common: 'rarityCommon',
};

/** The colour token of a rarity. */
export function rarityColor(colors: ThemeColors, rarity: Rarity): string {
  return colors[RARITY_COLOR[rarity]];
}

export interface ManaSymbolProps {
  /** One colour letter: W, U, B, R, G or C. */
  color: IdentityColor;
  /** Width and height. Default 15. */
  size?: number;
  style?: StyleProp<ViewStyle>;
}

/** One mana symbol. */
export function ManaSymbol({ color, size = 15, style }: ManaSymbolProps) {
  return (
    <Svg width={size} height={size} viewBox={manaViewBox} style={style}>
      {manaSymbols[color].map(([tag, attrs], index) => {
        const Element = ELEMENTS[tag];
        return <Element key={index} {...attrs} />;
      })}
    </Svg>
  );
}

export interface ManaPipsProps {
  colors: ManaColors;
  /** Each symbol's size. Default 15. */
  size?: number;
  style?: StyleProp<ViewStyle>;
}

/** A deck's colours as mana symbols, in W U B R G order. No colours draws colourless. */
export function ManaPips({ colors, size = 15, style }: ManaPipsProps) {
  const styles = useStyles();
  return (
    <View style={[styles.pips, style]} accessible accessibilityRole="image" accessibilityLabel={manaColorNames(colors)}>
      {identityColors(colors).map((color) => (
        <ManaSymbol key={color} color={color} size={size} />
      ))}
    </View>
  );
}

export interface GemProps {
  rarity: Rarity;
  /** Default 9. */
  size?: number;
  style?: StyleProp<ViewStyle>;
}

/** The rarity gem: mythic for first, rare for second, uncommon for third. */
export function Gem({ rarity, size = 9, style }: GemProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  return <View style={[styles.gem, { width: size, height: size, backgroundColor: rarityColor(colors, rarity) }, style]} />;
}

export interface IdentityBarProps {
  colors: ManaColors;
  /** No gaps and square ends: along the bottom edge of art. */
  flush?: boolean;
  /** Default 3. */
  height?: number;
  style?: StyleProp<ViewStyle>;
}

/** A deck's colours as a thin bar. */
export function IdentityBar({ colors: deckColors, flush = false, height = 3, style }: IdentityBarProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View
      style={[styles.identity, { height }, flush && styles.identityFlush, style]}
      accessible
      accessibilityRole="image"
      accessibilityLabel={manaColorNames(deckColors)}
    >
      {identityColors(deckColors).map((color) => (
        <View key={color} style={[styles.identityPart, flush && styles.identityPartFlush, { backgroundColor: colors[manaKey[color]] }]} />
      ))}
    </View>
  );
}

const useStyles = makeStyles(() => ({
  pips: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  gem: { borderRadius: 1.5, transform: [{ rotate: '45deg' }] },
  identity: { flexDirection: 'row', gap: 2 },
  identityFlush: { gap: 0 },
  identityPart: { flex: 1, borderRadius: 1 },
  identityPartFlush: { borderRadius: 0 },
}));
