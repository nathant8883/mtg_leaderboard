import { POWER_LAND, type PowerBreakdown } from '@podpal/core';
import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import { makeStyles, useTheme } from '@/theme';
import { alpha, elevationStyle, Press, Text } from '@/ui';

import { landFade } from './landing';

interface BreakdownSumProps {
  sum: PowerBreakdown;
  clock: SharedValue<number>;
  onExplain: (key: PowerBreakdown['startExplain'] | 'games' | 'composite') => void;
}

/** One piece of the sum, rising in at its turn as the landing ends. */
function Piece({ index, clock, style, children }: { index: number; clock: SharedValue<number>; style?: StyleProp<ViewStyle>; children?: ReactNode }) {
  const from = POWER_LAND.sumFrom + index * POWER_LAND.sumStagger;
  const rise = useAnimatedStyle(() => {
    const q = landFade(clock.get(), from, POWER_LAND.sumMs);
    return { opacity: q, transform: [{ translateY: (1 - q) * POWER_LAND.sumRise }] };
  });
  return <Animated.View style={[style, rise]}>{children}</Animated.View>;
}

/** The power as a sum: where it started, plus what the games did, equals the power. */
export function BreakdownSum({ sum, clock, onExplain }: BreakdownSumProps) {
  const styles = useStyles();
  const { colors, name } = useTheme();
  const tone = sum.tone === 'up' ? colors.signalGain : sum.tone === 'down' ? colors.signalLoss : colors.textPrimary;

  const cell = (index: number, value: string, word: string, onPress: () => void, power = false) => (
    <Piece index={index} clock={clock} style={styles.piece}>
      <Press
        onPress={onPress}
        label={`${value} ${word}`}
        focusRing="inside"
        scale={0.98}
        style={[styles.cell, power ? [styles.power, { boxShadow: `inset 0 0 0 1px ${alpha(colors.accent, 0.4)}` }] : elevationStyle(name, 1)]}
      >
        <Text style={[styles.value, { color: power ? colors.accent : index === 2 ? tone : colors.textPrimary }]}>{value}</Text>
        <Text variant="caption" color="textSecondary" numberOfLines={1} style={styles.word}>
          {word}
        </Text>
      </Press>
    </Piece>
  );
  const sign = (index: number, text: string) => (
    <Piece index={index} clock={clock} style={styles.sign}>
      <Text style={styles.signText} accessibilityElementsHidden importantForAccessibility="no">
        {text}
      </Text>
    </Piece>
  );

  return (
    <View style={styles.sum}>
      {cell(0, sum.start, sum.startLabel, () => onExplain(sum.startExplain))}
      {sign(1, '+')}
      {cell(2, sum.move, sum.games, () => onExplain('games'))}
      {sign(3, '=')}
      {cell(4, sum.power, 'Power', () => onExplain('composite'), true)}
    </View>
  );
}

const useStyles = makeStyles(({ colors, radius, type }) => ({
  sum: { flexDirection: 'row', alignItems: 'stretch', gap: 6 },
  piece: { flex: 1, minWidth: 0 },
  cell: { flex: 1, paddingTop: 12, paddingHorizontal: 12, paddingBottom: 11, borderRadius: radius.sm, backgroundColor: colors.bgSurface },
  power: { backgroundColor: colors.accentSoft },
  value: { fontFamily: type.statL.fontFamily, fontSize: 28, lineHeight: 30, fontVariant: ['tabular-nums'] },
  word: { marginTop: 6 },
  sign: { alignSelf: 'center' },
  signText: { fontFamily: type.title.fontFamily, fontSize: 18, lineHeight: 20, color: colors.textTertiary },
}));
