import { Circle, Line as SkiaLine, vec } from '@shopify/react-native-skia';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { useAnimatedReaction, useDerivedValue, type SharedValue } from 'react-native-reanimated';
import { CartesianChart, Line, useChartPressState, type ChartBounds } from 'victory-native';
import { scheduleOnRN } from 'react-native-worklets';

import { HAIRLINE, useChartColors, useChartFont, type ChartColors } from './theme';

interface Point extends Record<string, unknown> {
  x: number;
  y: number;
}

/**
 * Single-series line over an index axis. Press and hold, then drag, to
 * inspect a point; `renderReadout` gets the inspected index (or null) so the
 * caller shows its value above the plot instead of in a floating tooltip.
 */
export function LineChart({
  values,
  domain,
  baseline,
  markIndex,
  formatX,
  height = 200,
  renderReadout,
}: {
  values: number[];
  domain: [number, number];
  /** Solid hairline across the plot at this value */
  baseline?: number;
  /** A point to mark with a dot (e.g. the peak) */
  markIndex?: number;
  formatX: (index: number) => string;
  height?: number;
  renderReadout?: (index: number | null) => ReactNode;
}) {
  const chart = useChartColors();
  const font = useChartFont();
  const data: Point[] = values.map((y, x) => ({ x, y }));
  const { state, isActive } = useChartPressState({ x: 0, y: { y: 0 } });
  const [pressedIndex, setPressedIndex] = useState<number | null>(null);

  useAnimatedReaction(
    () => state.matchedIndex.value,
    (index, previous) => {
      if (index !== previous) scheduleOnRN(setPressedIndex, index >= 0 ? index : null);
    },
  );

  const selected = isActive ? pressedIndex : null;

  return (
    <View>
      {renderReadout?.(selected)}
      <View style={{ height }}>
        <CartesianChart
          data={data}
          xKey="x"
          yKeys={['y']}
          domain={{ y: domain }}
          domainPadding={{ left: 6, right: 6 }}
          padding={{ top: 8, bottom: 4 }}
          chartPressState={state}
          chartPressConfig={{ pan: { activateAfterLongPress: 120 } }}
          frame={{ lineWidth: 0 }}
          xAxis={{
            font,
            tickCount: Math.min(4, values.length),
            labelColor: chart.axisLabel,
            lineWidth: 0,
            formatXLabel: (x) => formatX(Math.round(x)),
          }}
          yAxis={[
            {
              font,
              tickCount: 4,
              labelColor: chart.axisLabel,
              lineColor: chart.grid,
              lineWidth: HAIRLINE,
              formatYLabel: (y) => String(Math.round(y)),
            },
          ]}
        >
          {({ points, chartBounds, yScale }) => (
            <>
              {baseline !== undefined && baseline >= domain[0] && baseline <= domain[1] && (
                <SkiaLine
                  p1={vec(chartBounds.left, yScale(baseline))}
                  p2={vec(chartBounds.right, yScale(baseline))}
                  color={chart.axisLabel}
                  strokeWidth={1}
                />
              )}
              <Line points={points.y} color={chart.line} strokeWidth={2} strokeCap="round" strokeJoin="round" curveType="monotoneX" />
              {markIndex !== undefined && points.y[markIndex]?.y != null && (
                <Marker x={points.y[markIndex].x} y={points.y[markIndex].y ?? 0} chart={chart} />
              )}
              {isActive && (
                <Crosshair x={state.x.position} y={state.y.y.position} bounds={chartBounds} chart={chart} />
              )}
            </>
          )}
        </CartesianChart>
      </View>
    </View>
  );
}

/** 8px dot with a 2px surface ring */
function Marker({ x, y, chart }: { x: number; y: number; chart: ChartColors }) {
  return (
    <>
      <Circle cx={x} cy={y} r={6} color={chart.ring} />
      <Circle cx={x} cy={y} r={4} color={chart.emphasis} />
    </>
  );
}

function Crosshair({ x, y, bounds, chart }: { x: SharedValue<number>; y: SharedValue<number>; bounds: ChartBounds; chart: ChartColors }) {
  const top = useDerivedValue(() => vec(x.value, bounds.top));
  const bottom = useDerivedValue(() => vec(x.value, bounds.bottom));
  return (
    <>
      <SkiaLine p1={top} p2={bottom} color={chart.axisLabel} strokeWidth={1} />
      <Circle cx={x} cy={y} r={7} color={chart.ring} />
      <Circle cx={x} cy={y} r={5} color={chart.emphasis} />
    </>
  );
}
