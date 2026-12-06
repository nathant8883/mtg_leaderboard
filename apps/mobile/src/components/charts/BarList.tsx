import { legacyColors as colors, legacySpacing as spacing } from '@podpal/tokens';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { chartColors } from './theme';

export interface BarListRow {
  key: string;
  /** Label column: text, pips, or both */
  label: ReactNode;
  value: number;
  valueLabel: string;
  /** Secondary value, e.g. a sample size */
  detail?: string;
}

/**
 * Horizontal bars with the label on the left and values in aligned columns on
 * the right: reads at phone width where long category names won't fit under columns.
 */
export function BarList({
  rows,
  max,
  labelWidth = 72,
}: {
  rows: BarListRow[];
  /** Full-width value; defaults to the largest row */
  max?: number;
  labelWidth?: number;
}) {
  const scaleMax = max ?? Math.max(1, ...rows.map((r) => r.value));
  return (
    <View style={styles.list}>
      {rows.map((row) => {
        const pct = Math.max(0, Math.min(1, row.value / scaleMax)) * 100;
        return (
          <View key={row.key} style={styles.row} accessible accessibilityLabel={`${row.key}: ${row.valueLabel}`}>
            <View style={[styles.label, { width: labelWidth }]}>
              {typeof row.label === 'string' ? (
                <Text style={styles.labelText} numberOfLines={1}>
                  {row.label}
                </Text>
              ) : (
                row.label
              )}
            </View>
            <View style={styles.track}>
              <View style={[styles.bar, { width: `${pct}%` }]} />
            </View>
            <Text style={styles.value}>{row.valueLabel}</Text>
            {row.detail !== undefined && <Text style={styles.detail}>{row.detail}</Text>}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 24 },
  label: { justifyContent: 'center' },
  labelText: { color: colors.textBody, fontSize: 13 },
  track: { flex: 1, justifyContent: 'center' },
  bar: { height: 12, minWidth: 2, borderTopRightRadius: 4, borderBottomRightRadius: 4, backgroundColor: chartColors.series },
  value: { color: colors.text, fontSize: 13, fontWeight: '600', minWidth: 40, textAlign: 'right', fontVariant: ['tabular-nums'] },
  detail: { color: colors.textMuted, fontSize: 12, minWidth: 28, textAlign: 'right', fontVariant: ['tabular-nums'] },
});
