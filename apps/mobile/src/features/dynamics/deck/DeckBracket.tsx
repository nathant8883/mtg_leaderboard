import {
  DECKLIST_SOURCE_NAMES,
  bracketLabel,
  bracketName,
  bracketScale,
  bracketSources,
  type BracketStep,
  type DeckBracket as Bracket,
} from '@podpal/core';
import type { ReactNode } from 'react';
import { Linking, View } from 'react-native';

import { makeStyles, useTheme, type ThemeColors } from '@/theme';
import { Icon, Press, Section, Text } from '@/ui';

interface BracketGaugeProps {
  bracket: Bracket;
  /** The list on its own site. */
  sourceUrl?: string | null;
}

/** The small gauge under the Bracket figure at the head of the page. */
export function BracketTicks({ bracket }: { bracket: number }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const fill: Record<BracketStep, string> = { below: colors.textSecondary, on: colors.accent, above: colors.lineStrong };
  return (
    <View style={styles.ticks} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {bracketScale(bracket).map((step) => (
        <View key={step.bracket} style={[styles.tick, { backgroundColor: fill[step.step] }]} />
      ))}
    </View>
  );
}

function gaugeFill(colors: ThemeColors, step: BracketStep): string {
  return step === 'on' ? colors.accent : step === 'below' ? colors.textSecondary : colors.bgRaised;
}

/** Bracket on the Power tab: its name, where the deck sits on the 1 to 5 scale, and the list site's own. */
export function BracketGauge({ bracket, sourceUrl }: BracketGaugeProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  const scale = bracketScale(bracket.bracket);
  const sources = bracketSources(bracket, DECKLIST_SOURCE_NAMES[bracket.source] || bracket.source);

  return (
    <Section title="Bracket" aside={bracketName(bracket.bracket)}>
      <View accessible accessibilityRole="image" accessibilityLabel={bracketLabel(bracket.bracket) || 'Bracket'}>
        <View style={styles.steps}>
          {scale.map((step) => (
            <View key={step.bracket} style={[styles.step, { backgroundColor: gaugeFill(colors, step.step) }]} />
          ))}
        </View>
        <View style={styles.numbers}>
          {scale.map((step) => (
            <Text key={step.bracket} style={[styles.number, step.step === 'on' && styles.numberOn]}>
              {step.bracket}
            </Text>
          ))}
        </View>
      </View>

      {sources.length > 0 ? (
        <View style={styles.sources}>
          {sources.map((source) => {
            const words: ReactNode = (
              <>
                <Icon name="link" size={14} color={colors.textSecondary} />
                <Text variant="label" color="textSecondary">
                  {source.label}
                </Text>
                <Text variant="label" color="textSecondary" tabular style={styles.sourceBracket}>
                  {source.bracket}
                </Text>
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
        </View>
      ) : null}
    </Section>
  );
}

const useStyles = makeStyles(({ colors, space, type }) => ({
  ticks: { flexDirection: 'row', gap: 2, marginTop: 6 },
  tick: { width: 8, height: 4, borderRadius: 1 },
  steps: { flexDirection: 'row', gap: space[1] },
  step: { flex: 1, height: 12, borderRadius: 2 },
  numbers: { flexDirection: 'row', alignItems: 'flex-start', marginTop: space[2] },
  number: { flex: 1, textAlign: 'center', fontFamily: type.displayM.fontFamily, fontSize: 22, lineHeight: 26, color: colors.textTertiary, fontVariant: ['lining-nums'] },
  numberOn: { fontSize: 30, lineHeight: 34, color: colors.textPrimary },
  sources: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space[4], rowGap: 6, marginTop: space[3], paddingBottom: 5 },
  source: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sourceBracket: { fontFamily: type.title.fontFamily },
  pressed: { opacity: 0.7 },
}));
