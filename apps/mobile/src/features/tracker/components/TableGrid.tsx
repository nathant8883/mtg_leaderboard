import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { slotRows } from '@/features/tracker/layout';
import { spacing } from '@/features/tracker/liveGameTheme';

/**
 * The table: two rows of seats filling the screen. 3-4 players get 2x2 (3
 * leaves one slot empty), 5-6 get 3x2. Seats rotate themselves.
 */
export function TableGrid({
  playerCount,
  renderSlot,
}: {
  playerCount: number;
  renderSlot: (position: number) => ReactNode;
}) {
  const rows = slotRows(playerCount);
  return (
    <SafeAreaView style={styles.grid} edges={['left', 'right']}>
      {rows.map((row, i) => (
        <View key={i} style={styles.row}>
          {row.map((position) => (
            <View key={position} style={styles.cell}>
              {renderSlot(position)}
            </View>
          ))}
        </View>
      ))}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  grid: { flex: 1, backgroundColor: '#000', padding: spacing.xs, gap: spacing.sm },
  row: { flex: 1, flexDirection: 'row', gap: spacing.sm },
  cell: { flex: 1 },
});
