import { cardTypeCounts, manaCurve, type IdentityColor, type ManaKey } from '@podpal/core';
import { manaKey } from '@podpal/tokens';
import { useQuery } from '@tanstack/react-query';
import { View } from 'react-native';

import { makeStyles, useTheme, type ThemeColors } from '@/theme';
import { Button, EmptyState, Group, LoadFailed, LoadingBlock, ManaSymbol, Row, SectionHead, Text } from '@/ui';

import { loadState, STATE_GAP } from '../parts';
import { deckPageKeys, fetchStats } from './requests';

const COLOUR_NAMES: Record<ManaKey, string> = {
  W: 'White',
  U: 'Blue',
  B: 'Black',
  R: 'Red',
  G: 'Green',
  M: 'Multicolour',
  C: 'Colourless',
};

/** A colour series: the mana colours, and gold for cards of more than one colour. */
function seriesColor(colors: ThemeColors, key: ManaKey): string {
  return key === 'M' ? colors.rarityRare : colors[manaKey[key]];
}

const HEIGHT = 120;
// How much of the chart's height the tallest stack takes: the mock leaves air over the curve
const TALLEST = 0.72;

/** The deck's mana curve stacked by colour, and how many cards of each type it plays. */
export function DeckCurve({ deckId }: { deckId: string }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const stats = useQuery({ queryKey: deckPageKeys.stats(deckId), queryFn: () => fetchStats(deckId) });

  const state = loadState([stats]);
  if (state === 'loading') return <LoadingBlock />;
  if (state === 'failed') return <LoadFailed style={STATE_GAP} onRetry={() => void stats.refetch()} />;
  if (!stats.data) {
    return (
      <EmptyState icon="deck" title="No stats" style={styles.state}>
        <Button size="s" onPress={() => void stats.refetch()}>
          Try again
        </Button>
      </EmptyState>
    );
  }

  const curve = manaCurve(stats.data);
  const types = cardTypeCounts(stats.data);
  const summary = curve.columns.map((column) => `mana value ${column.label}: ${column.total}`).join(', ');

  return (
    <>
      <SectionHead title="Mana curve" aside={`${stats.data.average_mana_value.toFixed(1)} average`} style={styles.head} />
      <View style={styles.curve} accessible accessibilityRole="image" accessibilityLabel={`Cards by ${summary}`}>
        {curve.columns.map((column) => (
          <View key={column.manaValue} style={[styles.column, { height: curve.max > 0 ? (column.total / curve.max) * TALLEST * HEIGHT : 0 }]}>
            {column.segments.map((segment) => (
              <View key={segment.key} style={[styles.segment, { flex: segment.count, backgroundColor: seriesColor(colors, segment.key) }]} />
            ))}
          </View>
        ))}
      </View>
      <View style={styles.axis} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {curve.columns.map((column) => (
          <Text key={column.manaValue} style={styles.axisLabel}>
            {column.label}
          </Text>
        ))}
      </View>
      <View style={styles.legend}>
        {curve.keys.map((key) => (
          <View key={key} style={styles.legendEntry} accessible accessibilityLabel={COLOUR_NAMES[key]}>
            <View style={[styles.swatch, { backgroundColor: seriesColor(colors, key) }]} />
            {key === 'M' ? (
              <Text variant="caption" color="textSecondary">
                {COLOUR_NAMES.M}
              </Text>
            ) : (
              <ManaSymbol color={key as IdentityColor} size={16} />
            )}
          </View>
        ))}
      </View>

      {types.length > 0 ? (
        <View style={styles.rule}>
          <Group>
            {types.map((type) => (
              <Row
                key={type.key}
                minHeight={44}
                accessibilityLabel={`${type.title}: ${type.count}`}
                trailing={
                  <Text variant="body" tabular>
                    {type.count}
                  </Text>
                }
              >
                <Text variant="bodyS">{type.title}</Text>
              </Row>
            ))}
          </Group>
        </View>
      ) : null}
    </>
  );
}

const useStyles = makeStyles(({ colors, space, type }) => ({
  state: { marginTop: space[5] },
  head: { marginTop: 42, marginBottom: 0 },
  curve: { flexDirection: 'row', alignItems: 'flex-end', gap: space[2], height: HEIGHT, marginTop: 14 },
  column: { flex: 1, flexDirection: 'column-reverse', gap: 2 },
  segment: { minHeight: 2, borderRadius: 2 },
  axis: { flexDirection: 'row', gap: space[2], marginTop: 6 },
  axisLabel: { flex: 1, textAlign: 'center', fontFamily: type.title.fontFamily, fontSize: 12, lineHeight: 14, color: colors.textTertiary },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 6, marginTop: space[3] },
  legendEntry: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatch: { width: 8, height: 8, borderRadius: 2 },
  rule: { marginTop: space[5], paddingTop: 30, borderTopWidth: 1, borderTopColor: colors.lineSubtle },
}));
