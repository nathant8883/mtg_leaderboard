import { bracketScale, type BracketStep, type RankLean } from '@podpal/core';
import { View } from 'react-native';

import { makeStyles, useTheme } from '@/theme';

/** The small gauge under the Bracket figure at the head of the page; its bracket red when the deck's power plays
 *  under its list's rules bracket, blue when over, as Power's sash. */
export function BracketTicks({ bracket, lean = null }: { bracket: number; lean?: RankLean }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const on = lean === 'under' ? colors.signalLoss : lean === 'over' ? colors.manaU : colors.accent;
  const fill: Record<BracketStep, string> = { below: colors.textSecondary, on, above: colors.lineStrong };
  return (
    <View style={styles.ticks} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {bracketScale(bracket).map((step) => (
        <View key={step.bracket} style={[styles.tick, { backgroundColor: fill[step.step] }]} />
      ))}
    </View>
  );
}

const useStyles = makeStyles(() => ({
  ticks: { flexDirection: 'row', gap: 2, marginTop: 6 },
  tick: { width: 8, height: 4, borderRadius: 1 },
}));
