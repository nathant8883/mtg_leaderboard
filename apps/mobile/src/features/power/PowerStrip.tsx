import { POWER_AXIS, stripDots, stripLeft, type PowerDot, type StripAxis, type StripDotKind } from '@podpal/core';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { makeStyles, useTheme } from '@/theme';
import { Text } from '@/ui';

interface PowerStripProps {
  dots: readonly PowerDot[];
  /** The deck the strip is drawn for: its dot is the large one. */
  deckId?: string | null;
  viewerId: string | null;
  /** The rankings' strip, where the viewer's decks are in the accent. */
  rank?: boolean;
  /** Default: power, 1 to 10. */
  axis?: StripAxis;
  /** A tick at this value: where a recent precon sits. */
  mark?: number | null;
}

/** Every ranked deck as a dot on a line: power 1 to 10, or the given scale. */
export function PowerStrip({ dots, deckId = null, viewerId, rank = false, axis = POWER_AXIS, mark = null }: PowerStripProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  const look: Record<StripDotKind, StyleProp<ViewStyle>> = {
    other: styles.dot,
    mine: rank ? [styles.dot, styles.mineRank, { backgroundColor: colors.accent, borderColor: colors.bgCanvas }] : [styles.dot, { backgroundColor: colors.textSecondary }],
    deck: [styles.dot, styles.deck, { backgroundColor: colors.accent, borderColor: colors.bgCanvas }],
  };
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={styles.strip}>
        <View style={styles.line} />
        {mark != null ? <View style={[styles.mark, { left: `${stripLeft(mark, axis)}%` }]} /> : null}
        {stripDots(dots, deckId, viewerId, axis).map((dot, index) => (
          <View key={index} style={[look[dot.kind], { left: `${dot.left}%` }]} />
        ))}
      </View>
      <View style={styles.axis}>
        {axis.labels.map((label, index) => (
          <Text key={index} style={styles.axisLabel}>
            {label}
          </Text>
        ))}
      </View>
    </View>
  );
}

const DOT = 8;
const DECK = 18;
const MINE = 14;

const useStyles = makeStyles(({ colors, type }) => ({
  strip: { height: 30, marginTop: 22 },
  line: { position: 'absolute', left: 0, right: 0, top: 14, height: 2, borderRadius: 1, backgroundColor: colors.lineSubtle },
  mark: { position: 'absolute', top: 4, width: 2, height: 22, marginLeft: -1, borderRadius: 1, backgroundColor: colors.textSecondary },
  dot: { position: 'absolute', top: 15 - DOT / 2, width: DOT, height: DOT, marginLeft: -DOT / 2, borderRadius: DOT / 2, backgroundColor: colors.lineStrong },
  // The ring is the canvas, so the dot stands clear of the line and its neighbours
  deck: { top: 15 - DECK / 2 - 3, width: DECK + 6, height: DECK + 6, marginLeft: -(DECK + 6) / 2, borderRadius: (DECK + 6) / 2, borderWidth: 3 },
  mineRank: { top: 15 - MINE / 2 - 2, width: MINE + 4, height: MINE + 4, marginLeft: -(MINE + 4) / 2, borderRadius: (MINE + 4) / 2, borderWidth: 2 },
  axis: { flexDirection: 'row', justifyContent: 'space-between' },
  axisLabel: { fontFamily: type.label.fontFamily, fontSize: 11, lineHeight: 14, color: colors.textTertiary },
}));
