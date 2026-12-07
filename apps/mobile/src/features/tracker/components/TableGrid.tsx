import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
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
}: {
  table: TableLayout;
  renderSeat: (seat: TableSeat) => ReactNode;
}) {
  const cell = (seat: TableSeat, weight: number) => (
    <Turned key={seat.position} rotation={seat.rotation} style={{ flex: weight }}>
      {renderSeat(seat)}
    </Turned>
  );
  return (
    <SafeAreaView style={styles.grid} edges={['left', 'right']}>
      {table.bands.map((band, i) =>
        band.kind === 'seat' ? (
          cell(band.slot, band.weight)
        ) : (
          <View key={`rows-${i}`} style={[styles.rows, { flex: band.weight }]}>
            {[band.far, band.near].map((row, r) => (
              <View key={r} style={styles.row}>
                {row.map(({ slot, weight }) => cell(slot, weight))}
              </View>
            ))}
          </View>
        ),
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  grid: { flex: 1, flexDirection: 'row', backgroundColor: '#000', padding: spacing.xs, gap: spacing.sm },
  rows: { gap: spacing.sm },
  row: { flex: 1, flexDirection: 'row', gap: spacing.sm },
});
