import { View } from 'react-native';
import { Bar, CartesianChart } from 'victory-native';

import { HAIRLINE, MAX_BAR_THICKNESS, useChartColors, useChartFont } from './theme';

export interface Column {
  label: string;
  value: number;
  /** Muted columns recede so the emphasized ones carry the story */
  muted?: boolean;
}

interface Datum extends Record<string, unknown> {
  label: string;
  value: number;
}

/**
 * Columns over a category axis with the value on each cap. Columns are in the
 * emphasis colour; `muted` ones stand back in grey.
 */
export function ColumnChart({
  columns,
  max,
  formatValue,
  height = 180,
}: {
  columns: Column[];
  /** Top of the value axis */
  max: number;
  formatValue: (value: number) => string;
  height?: number;
}) {
  const chart = useChartColors();
  const font = useChartFont();
  const labelFont = useChartFont(12);
  const data: Datum[] = columns.map(({ label, value }) => ({ label, value }));
  const slotPadding = columns.length <= 2 ? 60 : 32;

  return (
    <View style={{ height }}>
      <CartesianChart
        data={data}
        xKey="label"
        yKeys={['value']}
        domain={{ y: [0, max] }}
        domainPadding={{ left: slotPadding, right: slotPadding, top: 20 }}
        padding={{ top: 4, bottom: 4 }}
        frame={{ lineWidth: 0 }}
        xAxis={{
          font: labelFont,
          tickCount: columns.length,
          labelColor: chart.axisLabel,
          lineWidth: 0,
        }}
        yAxis={[
          {
            font,
            tickCount: 3,
            labelColor: chart.axisLabel,
            lineColor: chart.grid,
            lineWidth: HAIRLINE,
            formatYLabel: (v) => formatValue(v),
          },
        ]}
      >
        {({ points, chartBounds }) => {
          const slot = (chartBounds.right - chartBounds.left) / Math.max(1, points.value.length);
          const barWidth = Math.min(MAX_BAR_THICKNESS, slot * 0.6);
          return points.value.map((point, index) => (
            <Bar
              key={String(point.xValue)}
              points={[point]}
              chartBounds={chartBounds}
              barWidth={barWidth}
              roundedCorners={{ topLeft: 4, topRight: 4 }}
              color={columns[index]?.muted ? chart.muted : chart.emphasis}
              labels={{
                position: 'top',
                font,
                color: chart.label,
                formatLabel: (v) => (v == null ? '' : formatValue(v)),
              }}
            />
          ));
        }}
      </CartesianChart>
    </View>
  );
}
