import { powerText, type PowerTrend } from '@podpal/core';
import { useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Line, Polygon, Polyline, Rect } from 'react-native-svg';

import { makeStyles, useTheme } from '@/theme';
import { alpha, Text } from '@/ui';

const HEIGHT = 132;
const INSET = 8;

/** The power after every game, from the list score, wins solid and losses open, the bracket bands behind. */
export function PowerTrendChart({ trend }: { trend: PowerTrend }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const onLayout = (event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width);
  const X = (x: number) => INSET + x * (width - INSET * 2);
  const Y = (y: number) => HEIGHT - y * HEIGHT;
  const first = trend.points[0];
  const last = trend.points[trend.points.length - 1];
  const line = trend.points.map((p) => `${X(p.x)},${Y(p.y)}`).join(' ');
  const area = `${line} ${X(1)},${HEIGHT} ${X(0)},${HEIGHT}`;

  return (
    <View style={styles.trend}>
      <View style={styles.plot} onLayout={onLayout} accessible accessibilityRole="image" accessibilityLabel={`Power ${powerText(first.power)} to ${powerText(last.power)}`}>
        {width > 0 ? (
          <Svg width={width} height={HEIGHT}>
            {trend.bands.map((band) => (
              <Rect
                key={`band-${band.bracket}`}
                x={0}
                y={Y(band.to)}
                width={width}
                height={Y(band.from) - Y(band.to)}
                fill={band.lit ? alpha(colors.accent, 0.05) : 'transparent'}
              />
            ))}
            {trend.bands.slice(0, -1).map((band) => (
              <Line key={`edge-${band.bracket}`} x1={0} x2={width} y1={Y(band.to)} y2={Y(band.to)} stroke={colors.lineSubtle} strokeWidth={1} />
            ))}
            <Polygon points={area} fill={alpha(colors.textPrimary, 0.06)} />
            <Polyline points={line} fill="none" stroke={colors.textSecondary} strokeWidth={2} strokeLinejoin="round" />
            {trend.points.map((point, index) => {
              const cx = X(point.x);
              const cy = Y(point.y);
              switch (point.kind) {
                case 'start':
                  return <Circle key={index} cx={cx} cy={cy} r={3.5} fill={colors.textTertiary} />;
                case 'win':
                  return <Circle key={index} cx={cx} cy={cy} r={4.5} fill={colors.textPrimary} stroke={colors.bgCanvas} strokeWidth={2} />;
                case 'loss':
                  return <Circle key={index} cx={cx} cy={cy} r={3} fill={colors.bgCanvas} stroke={colors.textSecondary} strokeWidth={2} />;
                case 'last':
                  return <Circle key={index} cx={cx} cy={cy} r={7} fill={colors.accent} stroke={colors.bgCanvas} strokeWidth={3} />;
              }
            })}
          </Svg>
        ) : null}
        {trend.bands.map((band) => (
          <Text key={band.bracket} style={[styles.bandNumber, band.lit && styles.bandLit, { top: Y(band.to) + 4 }]}>
            {band.bracket}
          </Text>
        ))}
        {width > 0 ? (
          <Text style={[styles.now, { right: width - X(last.x) + 10, bottom: HEIGHT - Y(last.y) + 10 }]}>{powerText(last.power)}</Text>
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

const useStyles = makeStyles(({ colors, type }) => ({
  trend: { marginTop: 6 },
  plot: { height: HEIGHT },
  bandNumber: { position: 'absolute', left: 2, fontFamily: type.displayM.fontFamily, fontSize: 13, lineHeight: 14, color: colors.textTertiary, fontVariant: ['lining-nums'] },
  bandLit: { color: colors.accent },
  now: { position: 'absolute', fontFamily: type.title.fontFamily, fontSize: 15, lineHeight: 16, color: colors.textPrimary, fontVariant: ['tabular-nums'] },
  dates: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  date: { fontFamily: type.title.fontFamily, fontSize: 11, lineHeight: 12, color: colors.textTertiary },
}));
