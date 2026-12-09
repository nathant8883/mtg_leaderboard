import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Turned } from '@/features/tracker/components/primitives';
import type { TableLayout, TableSeat } from '@/features/tracker/layout';
import { spacing } from '@/features/tracker/liveGameTheme';

/**
 * The table, filling the screen, laid out from seatGeometry (layout.ts).
 *
 * React Native has no grid, so the table is the geometry's bands side by side:
 * a band is either two rows of seats (far row over near row) or one seat as
 * tall as the table. Facing across or one way there is one band, the two rows
 * the tracker has always drawn: 2x2 for 3-4 players (3 leaves one slot empty),
 * 3x2 for 5-6. Facing outward the two end seats are bands of their own.
 *
 * Every seat is turned here, as one piece: whatever `renderSeat` returns is
 * laid out in its player's own frame and reads upright from where they sit.
 */
export function TableGrid({
  table,
  renderSeat,
  gap = spacing.sm,
}: {
  table: TableLayout;
  renderSeat: (seat: TableSeat) => ReactNode;
  /** Between seats: the live game's 8, or seat assignment's 12 (the web's grid gap) */
  gap?: number;
}) {
  const cell = (seat: TableSeat, weight: number) => (
    <Turned key={seat.position} rotation={seat.rotation} style={{ flex: weight }}>
      {renderSeat(seat)}
    </Turned>
  );
  return (
    <SafeAreaView style={[styles.grid, { gap }]} edges={EDGES}>
      {table.bands.map((band, i) =>
        band.kind === 'seat' ? (
          cell(band.slot, band.weight)
        ) : (
          <View key={`rows-${i}`} style={{ flex: band.weight, gap }}>
            {[band.far, band.near].map((row, r) => (
              <View key={r} style={[styles.row, { gap }]}>
                {row.map(({ slot, weight }) => cell(slot, weight))}
              </View>
            ))}
          </View>
        ),
      )}
    </SafeAreaView>
  );
}

/**
 * A layer over the table whose box is the table's own: the screen less the same safe-area
 * insets and padding TableGrid keeps. Its middle is the table's middle whatever the insets:
 * the point seatHub measures from, which is always in a gap between seats (where the rows and
 * columns cross; facing outward, where the middle band's seats meet). The centre button and
 * its menu are placed in it.
 */
export function TableCentre({ style, children }: { style?: StyleProp<ViewStyle>; children: ReactNode }) {
  return (
    <SafeAreaView style={[styles.centreLayer, style]} edges={EDGES} pointerEvents="box-none">
      <View style={styles.board} pointerEvents="box-none">
        {children}
      </View>
    </SafeAreaView>
  );
}

const EDGES = ['left', 'right'] as const;

const styles = StyleSheet.create({
  centreLayer: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, padding: spacing.xs },
  board: { flex: 1 },
  grid: { flex: 1, flexDirection: 'row', backgroundColor: '#000', padding: spacing.xs },
  row: { flex: 1, flexDirection: 'row' },
});
