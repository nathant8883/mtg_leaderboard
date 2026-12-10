import { powerText, type PowerTrend } from '@podpal/core';
import { useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Line, Polyline } from 'react-native-svg';

import { makeStyles, useTheme } from '@/theme';
import { Text } from '@/ui';

const HEIGHT = 140;
/** Room above the highest line and under the lowest */
const PAD = 6;
/** Where the lines start, right of their numbers, and where the points start and end */
const LINE_FROM = 22;
const FIRST = 26;
const LAST_INSET = 14;

/** The power after every game from where it started, wins solid and losses open, on whole-number lines with the
 *  bracket edges a shade stronger. */
export function PowerTrendChart({ trend }: { trend: PowerTrend }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const onLayout = (event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width);
  const X = (x: number) => FIRST + x * (width - FIRST - LAST_INSET);
  const Y = (y: number) => PAD + (HEIGHT - PAD * 2) * (1 - y);
  const first = trend.points[0];
  const last = trend.points[trend.points.length - 1];
  const line = trend.points.map((p) => `${X(p.x)},${Y(p.y)}`).join(' ');

  return (
    <View style={styles.trend}>
      <View style={styles.plot} onLayout={onLayout} accessible accessibilityRole="image" accessibilityLabel={`Power ${powerText(first.power)} to ${powerText(last.power)}`}>
        {width > 0 ? (
          <Svg width={width} height={HEIGHT}>
            {trend.lines.map((grid) => (
              <Line
                key={grid.value}
                x1={LINE_FROM}
                x2={width}
                y1={Y(grid.y)}
                y2={Y(grid.y)}
                stroke={grid.edge ? colors.lineStrong : colors.lineSubtle}
                strokeWidth={1}
                strokeDasharray={grid.edge ? undefined : [2, 4]}
              />
            ))}
            <Polyline points={line} fill="none" stroke={colors.textSecondary} strokeWidth={2} strokeLinejoin="round" />
            {trend.points.map((point, index) => {
              const cx = X(point.x);
              const cy = Y(point.y);
              switch (point.kind) {
                case 'start':
                  return <Circle key={index} cx={cx} cy={cy} r={4} fill={colors.textTertiary} />;
                case 'win':
                  return <Circle key={index} cx={cx} cy={cy} r={4.5} fill={colors.textPrimary} stroke={colors.bgCanvas} strokeWidth={2} />;
                case 'loss':
                  return <Circle key={index} cx={cx} cy={cy} r={4} fill={colors.bgCanvas} stroke={colors.textSecondary} strokeWidth={2} />;
                case 'last':
                  return <Circle key={index} cx={cx} cy={cy} r={7} fill={colors.accent} stroke={colors.bgCanvas} strokeWidth={3} />;
              }
            })}
          </Svg>
        ) : null}
        {width > 0
          ? trend.lines.map((grid) => (
              <Text key={grid.value} style={[styles.value, { top: Y(grid.y) - VALUE_LINE / 2 }]}>
                {grid.value}
              </Text>
            ))
          : null}
        {width > 0 ? (
          <>
            <Text
              style={[
                styles.start,
                { left: X(first.x) - START_BOX / 2 },
                trend.startBelow ? { top: Y(first.y) + 18 - START_LINE + 3 } : { top: Y(first.y) - 10 - START_LINE + 3 },
              ]}
            >
              {powerText(first.power)}
            </Text>
            <Text style={[styles.now, { right: width - X(last.x) + 12, top: Y(last.y) - 12 - NOW_LINE + 3 }]}>{powerText(last.power)}</Text>
          </>
        ) : null}
      </View>
      <View style={styles.dates} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {trend.dates.map((date) => (
          <Text key={date.x} style={styles.date}>
            {date.text}
          </Text>
        ))}
      </View>
    </View>
  );
}

const VALUE_LINE = 12;
const START_LINE = 14;
const START_BOX = 48;
const NOW_LINE = 16;

const useStyles = makeStyles(({ colors, type }) => ({
  trend: { marginTop: 6 },
  plot: { height: HEIGHT },
  value: { position: 'absolute', left: 0, fontFamily: type.title.fontFamily, fontSize: 11, lineHeight: VALUE_LINE, color: colors.textTertiary, fontVariant: ['tabular-nums'] },
  start: {
    position: 'absolute',
    width: START_BOX,
    textAlign: 'center',
    fontFamily: type.title.fontFamily,
    fontSize: 13,
    lineHeight: START_LINE,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  now: { position: 'absolute', fontFamily: type.title.fontFamily, fontSize: 15, lineHeight: NOW_LINE, color: colors.textPrimary, fontVariant: ['tabular-nums'] },
  dates: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8, paddingLeft: LINE_FROM },
  date: { fontFamily: type.title.fontFamily, fontSize: 11, lineHeight: 12, color: colors.textTertiary },
}));
