import type { ReactNode } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Turned } from '@/features/tracker/components/primitives';
import type { TableLayout, TableSeat } from '@/features/tracker/layout';
import { makeStyles, useTheme } from '@/theme';

/**
 * The table for seat assignment, laid out as the game will have it (layout.ts, from
 * seatGeometry): bands side by side, each two rows of seats or one seat as tall as the
 * table, every seat turned as one piece to face its player.
 */
export function SeatTable({ table, renderSeat }: { table: TableLayout; renderSeat: (seat: TableSeat) => ReactNode }) {
  const styles = useStyles();
  const { space } = useTheme();
  const insets = useSafeAreaInsets();
  const cell = (seat: TableSeat, weight: number) => (
    <Turned key={seat.position} rotation={seat.rotation} style={{ flex: weight }}>
      {renderSeat(seat)}
    </Turned>
  );
  return (
    <View
      style={[
        styles.table,
        {
          paddingTop: Math.max(space[1], insets.top),
          paddingRight: Math.max(space[1], insets.right),
          paddingBottom: Math.max(space[1], insets.bottom),
          paddingLeft: Math.max(space[1], insets.left),
        },
      ]}
    >
      {table.bands.map((band, index) =>
        band.kind === 'seat' ? (
          cell(band.slot, band.weight)
        ) : (
          <View key={`rows-${index}`} style={[styles.rows, { flex: band.weight }]}>
            {[band.far, band.near].map((row, r) => (
              <View key={r} style={styles.row}>
                {row.map(({ slot, weight }) => cell(slot, weight))}
              </View>
            ))}
          </View>
        ),
      )}
    </View>
  );
}

const useStyles = makeStyles(({ colors, space }) => ({
  table: { flex: 1, flexDirection: 'row', gap: space[3], backgroundColor: colors.bgSunken },
  rows: { gap: space[3] },
  row: { flex: 1, flexDirection: 'row', gap: space[3] },
}));
