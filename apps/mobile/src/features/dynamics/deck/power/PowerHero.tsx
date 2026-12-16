import { deckBracket, POWER_LAND, powerBand, powerRank, powerText, type PowerPreconMark } from '@podpal/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedReaction, useAnimatedStyle, useReducedMotion, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { makeStyles, useTheme } from '@/theme';
import { BracketBand, Gem, Press, Text } from '@/ui';

import { landFade, landValue } from './landing';

interface PowerHeroProps {
  power: number;
  /** Its list's rules bracket; null without a list */
  rules: number | null;
  rank: number | null;
  rankedOf: number;
  precons: PowerPreconMark | null;
  deckId: string;
  clock: SharedValue<number>;
  onExplain: () => void;
}

/** The score and its place, the band with its bracket lit (as Power's rankings group it: never below its list's rules
 *  bracket), and that bracket under it with the sash when its power plays under or over it. */
export function PowerHero({ power, rules, rank: place, rankedOf, precons, deckId, clock, onExplain }: PowerHeroProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  const rank = powerRank(place);
  const shown = deckBracket(rules, power);
  const plays = shown?.bracket ?? powerBand(power);
  const lean = shown?.lean ?? null;
  const reduced = useReducedMotion();
  const [tenths, setTenths] = useState(() => Math.round((reduced ? power : 1) * 10));

  // The number counts up with the caret; the text changes only when its tenth does
  useAnimatedReaction(
    () => Math.round(landValue(clock.get(), power) * 10),
    (now, before) => {
      if (now !== before) scheduleOnRN(setTenths, now);
    },
  );
  const rankIn = useAnimatedStyle(() => {
    const shown = landFade(clock.get(), POWER_LAND.rankFrom, POWER_LAND.rankMs);
    return { opacity: shown, transform: [{ translateY: (1 - shown) * POWER_LAND.rankRise }] };
  });
  const lineIn = useAnimatedStyle(() => ({ opacity: landFade(clock.get(), POWER_LAND.lineFrom, POWER_LAND.lineMs) }));

  return (
    <View>
      <View style={styles.score}>
        <Press onPress={onExplain} label={`Power ${powerText(power)}`} scale={0.98}>
          <Text style={styles.scoreValue}>{(tenths / 10).toFixed(1)}</Text>
          <Text variant="label" color="textSecondary" style={styles.scoreWord}>
            Power
          </Text>
        </Press>
        {rank ? (
          <Animated.View style={rankIn}>
            <Press
              role="link"
              label={`${rank.text} of ${rankedOf} decks`}
              onPress={() => router.push({ pathname: '/stats', params: { tab: 'power', deck: deckId } })}
              style={styles.rank}
              pressedStyle={styles.pressed}
            >
              <View style={styles.rankLine}>
                {rank.rarity ? <Gem rarity={rank.rarity} /> : null}
                <Text style={styles.rankText}>{rank.text}</Text>
              </View>
              <Text variant="label" color="textSecondary" style={styles.rankWord}>
                of {rankedOf} decks
              </Text>
            </Press>
          </Animated.View>
        ) : null}
      </View>

      <BracketBand style={styles.band} size="m" caret={power} lit={plays} mark={precons?.median} elapsed={clock} />

      <Animated.View style={[styles.line, lineIn]}>
        <Text style={styles.lineBracket}>Bracket {plays}</Text>
        {lean ? (
          <View
            style={[styles.sash, { backgroundColor: lean === 'under' ? colors.signalLoss : colors.manaU }]}
            accessible
            accessibilityRole="image"
            accessibilityLabel={rules != null ? `List Bracket ${rules}` : undefined}
          />
        ) : null}
      </Animated.View>
    </View>
  );
}

const useStyles = makeStyles(({ colors, type }) => ({
  score: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 24 },
  scoreValue: { fontFamily: type.life.fontFamily, fontSize: 80, lineHeight: 72, letterSpacing: -1.6, color: colors.textPrimary },
  scoreWord: { marginTop: 10 },
  rank: { alignItems: 'flex-end' },
  rankLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rankText: { fontFamily: type.statL.fontFamily, fontSize: 30, lineHeight: 32, color: colors.textPrimary },
  rankWord: { marginTop: 8 },
  pressed: { opacity: 0.7 },
  band: { marginTop: 24 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14 },
  sash: { width: 6, height: 16, borderRadius: 1, transform: [{ skewX: '-20deg' }] },
  lineBracket: { fontFamily: type.displayM.fontFamily, fontSize: 19, lineHeight: 22, color: colors.textPrimary, fontVariant: ['lining-nums'] },
}));
