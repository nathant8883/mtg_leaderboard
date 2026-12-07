import type { ReactNode } from 'react';
import { View } from 'react-native';

import { makeStyles } from '@/theme';
import { Text } from '@/ui';

import { useChartColors } from './theme';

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
  const styles = useStyles();
  const chart = useChartColors();
  const scaleMax = max ?? Math.max(1, ...rows.map((r) => r.value));
  return (
    <View style={styles.list}>
      {rows.map((row) => {
        const pct = Math.max(0, Math.min(1, row.value / scaleMax)) * 100;
        return (
          <View key={row.key} style={styles.row} accessible accessibilityLabel={`${row.key}: ${row.valueLabel}`}>
            <View style={[styles.label, { width: labelWidth }]}>
              {typeof row.label === 'string' ? (
                <Text variant="bodyS" color="textSecondary" numberOfLines={1}>
                  {row.label}
                </Text>
              ) : (
                row.label
              )}
            </View>
            <View style={[styles.track, { backgroundColor: chart.track }]}>
              <View style={[styles.bar, { width: `${pct}%`, backgroundColor: chart.series }]} />
            </View>
            <Text style={styles.value}>{row.valueLabel}</Text>
            {row.detail !== undefined && <Text style={styles.detail}>{row.detail}</Text>}
          </View>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles(({ colors, radius, space, type }) => ({
  list: { gap: space[2] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[2], minHeight: space[6] },
  label: { justifyContent: 'center' },
  track: { flex: 1, height: 10, borderRadius: radius.xs / 2, overflow: 'hidden' },
  bar: { height: '100%', minWidth: 2, borderRadius: radius.xs / 2 },
  value: { ...type.statS, color: colors.textPrimary, minWidth: 40, textAlign: 'right' },
  detail: { ...type.caption, color: colors.textTertiary, minWidth: 28, textAlign: 'right', fontVariant: ['tabular-nums'] },
}));
