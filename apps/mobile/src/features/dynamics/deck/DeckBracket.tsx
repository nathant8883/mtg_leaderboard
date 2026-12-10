import { bracketScale, type BracketStep } from '@podpal/core';
import { View } from 'react-native';

import { makeStyles, useTheme } from '@/theme';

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

const useStyles = makeStyles(() => ({
  ticks: { flexDirection: 'row', gap: 2, marginTop: 6 },
  tick: { width: 8, height: 4, borderRadius: 1 },
}));
