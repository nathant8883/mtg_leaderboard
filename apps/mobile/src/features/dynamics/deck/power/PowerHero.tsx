import { bandLine, POWER_LAND, powerRank, powerText, type BandDot, type BracketSource, type PowerPreconMark } from '@podpal/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, View } from 'react-native';
import Animated, { useAnimatedReaction, useAnimatedStyle, useReducedMotion, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { makeStyles, useTheme } from '@/theme';
import { BracketBand, Gem, Icon, Press, Text } from '@/ui';

import { landFade, landValue } from './landing';

interface PowerHeroProps {
  power: number;
  rank: number | null;
  rankedOf: number;
  /** The rules bracket; null with no list */
  rules: number | null;
  dots: readonly BandDot[];
  precons: PowerPreconMark | null;
  sources: readonly BracketSource[];
  sourceUrl?: string | null;
  deckId: string;
  clock: SharedValue<number>;
  onExplain: () => void;
}

/** The score and its place, the band it lands in, and the bracket under it. */
export function PowerHero({ power, rank: place, rankedOf, rules, dots, precons, sources, sourceUrl, deckId, clock, onExplain }: PowerHeroProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  const rank = powerRank(place);
  const line = bandLine(power, rules);
  const reduced = useReducedMotion();
  const [tenths, setTenths] = useState(() => Math.round((reduced ? power : 1) * 10));

  // The number counts up with the needle; the text changes only when its tenth does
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
              onPress={() => router.push({ pathname: '/stats/power', params: { deck: deckId } })}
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

      <BracketBand style={styles.band} size="m" value={power} lit={line.bracket} dots={dots} mark={precons?.median} elapsed={clock} />

      <Animated.View style={[styles.line, lineIn]}>
        {line.bracket != null ? (
          <>
            <Text style={styles.lineBracket}>Bracket {line.bracket}</Text>
            <Text variant="label" color="textSecondary">
              {line.name}
            </Text>
            {line.playsLike != null ? (
              <Text variant="label" color="signalWarn">
                · plays like {line.playsLike}
              </Text>
            ) : null}
          </>
        ) : (
          <Text style={styles.lineBracket}>No bracket</Text>
        )}
        {sources.map((source) => {
          const words = (
            <>
              <Icon name="link" size={14} color={colors.textSecondary} />
              <Text variant="label" color="textSecondary">
                {source.label}
              </Text>
              <Text style={styles.sourceBracket}>{source.bracket}</Text>
            </>
          );
          const label = `${source.label} bracket ${source.bracket}`;
          return sourceUrl ? (
            <Press
              key={source.key}
              role="link"
              label={label}
              hitSlop={10}
              onPress={() => void Linking.openURL(sourceUrl)}
              style={styles.source}
              pressedStyle={styles.pressed}
            >
              {words}
            </Press>
          ) : (
            <View key={source.key} style={styles.source} accessible accessibilityLabel={label}>
              {words}
            </View>
          );
        })}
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
  band: { marginTop: 26 },
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 8, rowGap: 4, marginTop: 14 },
  lineBracket: { fontFamily: type.displayM.fontFamily, fontSize: 19, lineHeight: 22, color: colors.textPrimary, fontVariant: ['lining-nums'] },
  source: { flexDirection: 'row', alignItems: 'center', gap: 6, marginLeft: 'auto', alignSelf: 'center' },
  sourceBracket: { fontFamily: type.statM.fontFamily, fontSize: 15, lineHeight: 18, color: colors.textPrimary },
}));
