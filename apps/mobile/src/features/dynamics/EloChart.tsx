import type { StatsEloChart } from '@podpal/core';
import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Line, Polyline, Text as SvgText } from 'react-native-svg';

import { makeStyles, useTheme } from '@/theme';

interface EloChartProps {
  chart: StatsEloChart;
}

// The mock's measures: the plot starts clear of the axis numbers and stops short of the edge
// by the last point's radius; the top and bottom ticks sit 20 from the chart's edges.
const HEIGHT = 120;
const PLOT_LEFT = 34;
const PLOT_RIGHT = 4;
const PLOT_TOP = 20;
const PLOT_BOTTOM = 100;

/** A player's Elo after each game: the line, its peak in the accent, the latest game's point. */
export function EloChart({ chart }: EloChartProps) {
  const styles = useStyles();
  const { colors, type } = useTheme();
  // Drawn at the column's own width, so the numbers and points keep their size
  const [width, setWidth] = useState(0);

  const x = (at: number) => PLOT_LEFT + at * Math.max(0, width - PLOT_LEFT - PLOT_RIGHT);
  const y = (at: number) => PLOT_TOP + at * (PLOT_BOTTOM - PLOT_TOP);
  const round = (value: number) => Math.round(value * 10) / 10;

  const { points, ticks, peak, last } = chart;
  // The peak's number sits beside its point, on whichever side has the room
  const peakOnLeft = peak ? x(peak.x) > width - 60 : false;

  const lowest = Math.min(...points.map((point) => point.elo));
  const highest = Math.max(...points.map((point) => point.elo));
  const label =
    points.length === 1
      ? `Elo after 1 game: ${last.elo}`
      : `Elo after each of ${points.length} games: from ${points[0].elo} to ${last.elo}, lowest ${lowest}, highest ${highest}`;

  return (
    <View
      style={styles.chart}
      onLayout={(event) => setWidth(Math.round(event.nativeEvent.layout.width))}
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
    >
      {width > 0 ? (
        <Svg width={width} height={HEIGHT} viewBox={`0 0 ${width} ${HEIGHT}`}>
          {ticks.map((tick, index) => (
            <Line
              key={`line-${tick.value}`}
              x1={0}
              x2={width}
              y1={y(tick.y)}
              y2={y(tick.y)}
              stroke={colors.lineSubtle}
              strokeWidth={1}
              strokeDasharray={index === 1 ? '2 4' : undefined}
            />
          ))}
          {ticks.map((tick) => (
            <SvgText key={`tick-${tick.value}`} x={0} y={y(tick.y) - 4} fontFamily={type.caption.fontFamily} fontSize={10} fill={colors.textTertiary}>
              {tick.value}
            </SvgText>
          ))}
          {points.length > 1 ? (
            <Polyline
              points={points.map((point) => `${round(x(point.x))},${round(y(point.y))}`).join(' ')}
              fill="none"
              stroke={colors.textPrimary}
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          ) : null}
          {peak ? (
            <>
              <Circle cx={x(peak.x)} cy={y(peak.y)} r={3.5} fill={colors.accent} />
              <SvgText
                x={x(peak.x) + (peakOnLeft ? -10 : 10)}
                y={y(peak.y) - 4}
                textAnchor={peakOnLeft ? 'end' : 'start'}
                fontFamily={type.title.fontFamily}
                fontSize={12}
                fill={colors.accent}
              >
                {peak.elo}
              </SvgText>
            </>
          ) : null}
          <Circle cx={x(last.x)} cy={y(last.y)} r={4} fill={colors.textPrimary} />
        </Svg>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles(() => ({
  chart: { height: HEIGHT },
}));
