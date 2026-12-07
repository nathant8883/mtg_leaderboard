import {
  DECKLIST_SOURCE_NAMES,
  bracketLabel,
  bracketReasonRows,
  bracketScale,
  bracketSources,
  cardFinder,
  type BracketCardKey,
  type BracketStep,
  type DeckBracket as Bracket,
  type DecklistCard,
} from '@podpal/core';
import type { ReactNode } from 'react';
import { Linking, Pressable, View } from 'react-native';

import { makeStyles, useTheme, type ThemeColors } from '@/theme';
import { Gem, Icon, Text, type IconName } from '@/ui';

import { CardGrid } from './CardGrid';
import { GroupHead } from './DeckCards';

interface DeckBracketProps {
  bracket: Bracket;
  /** The list's cards, for their pictures. Missing when the list is hidden from this player. */
  cards?: readonly DecklistCard[] | null;
  /** The list on its own site. */
  sourceUrl?: string | null;
}

const REASON_ICONS: Record<Exclude<BracketCardKey, 'game_changers'>, IconName> = {
  combos: 'bolt',
  mass_land_denial: 'skull',
  extra_turns: 'undo',
  tutors: 'search',
};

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

/** Where the deck sits on the 1 to 5 scale, and each thing that put it there with its cards. */
export function DeckBracket({ bracket, cards, sourceUrl }: DeckBracketProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  const scale = bracketScale(bracket.bracket);
  const sources = bracketSources(bracket, DECKLIST_SOURCE_NAMES[bracket.source] || bracket.source);
  const rows = bracketReasonRows(bracket);
  const find = cardFinder(cards);

  return (
    <>
      <View style={styles.gauge} accessible accessibilityRole="image" accessibilityLabel={bracketLabel(bracket.bracket) || 'Bracket'}>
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
              <Pressable
                key={source.key}
                accessibilityRole="link"
                accessibilityLabel={label}
                hitSlop={10}
                onPress={() => void Linking.openURL(sourceUrl)}
                style={({ pressed }) => [styles.source, pressed && styles.pressed]}
              >
                {words}
              </Pressable>
            ) : (
              <View key={source.key} style={styles.source} accessible accessibilityLabel={label}>
                {words}
              </View>
            );
          })}
        </View>
      ) : null}

      {rows.map((row) => (
        <View key={row.key}>
          <GroupHead
            title={row.title}
            count={row.count}
            mark={row.key === 'game_changers' ? <Gem rarity="mythic" /> : <Icon name={REASON_ICONS[row.key]} size={16} color={colors.textSecondary} />}
          />
          <View style={styles.groups}>
            {row.groups.map((names, group) => (
              <CardGrid key={group} marks={false} cards={names.map((name, index) => ({ key: `${group}-${index}-${name}`, name, card: find(name) }))} />
            ))}
          </View>
        </View>
      ))}
    </>
  );
}

const useStyles = makeStyles(({ colors, space, type }) => ({
  ticks: { flexDirection: 'row', gap: 2, marginTop: 6 },
  tick: { width: 8, height: 4, borderRadius: 1 },
  gauge: { marginTop: space[5] },
  steps: { flexDirection: 'row', gap: space[1] },
  step: { flex: 1, height: 12, borderRadius: 2 },
  numbers: { flexDirection: 'row', alignItems: 'flex-start', marginTop: space[2] },
  number: { flex: 1, textAlign: 'center', fontFamily: type.displayM.fontFamily, fontSize: 22, lineHeight: 26, color: colors.textTertiary, fontVariant: ['lining-nums'] },
  numberOn: { fontSize: 30, lineHeight: 34, color: colors.textPrimary },
  sources: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space[4], rowGap: 6, marginTop: space[3], paddingBottom: 5 },
  source: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sourceBracket: { fontFamily: type.title.fontFamily },
  pressed: { opacity: 0.7 },
  groups: { gap: space[4] },
}));
