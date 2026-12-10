import {
  DOT_CHART,
  DOT_FADED,
  DOT_RISE,
  dotBottom,
  dotChartHeight,
  dotFaded,
  dotLeft,
  dotRiseDelay,
  type DotChart,
  type RankView,
} from '@podpal/core';
import { Canvas, Picture, Skia } from '@shopify/react-native-skia';
import { memo, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { Easing, useDerivedValue, useSharedValue, withTiming } from 'react-native-reanimated';

import { useTheme } from '@/theme';
import { useReducedMotion } from '@/ui';

interface PowerDotsProps {
  chart: DotChart;
  view: RankView;
  /** Raise the dots in: the screen has just opened. */
  rise: boolean;
}

/** Past the last dot's rise: the chart at rest. */
const AT_REST = 1e9;
const RADIUS = DOT_CHART.dot / 2;

/** The dot chart over the band: every deck one small dot, stacked by power; the viewer's in the accent, the ones the
 *  screen is not showing faded. Drawn as one picture on the UI thread, however many decks the pod has. */
export const PowerDots = memo(function PowerDots({ chart, view, rise }: PowerDotsProps) {
  const { colors, motion } = useTheme();
  const reduced = useReducedMotion();
  const [width, setWidth] = useState(0);
  const height = dotChartHeight(chart.levels);

  const dots = useMemo(
    () => ({
      x: chart.dots.map((dot) => dotLeft(dot.column, width) + RADIUS),
      y: chart.dots.map((dot) => height - dotBottom(dot.level) - RADIUS),
      delay: chart.dots.map(dotRiseDelay),
      mine: chart.dots.map((dot) => dot.mine),
    }),
    [chart, width, height],
  );
  const shown = useMemo(() => chart.dots.map((dot) => (dotFaded(dot, view) ? DOT_FADED : 1)), [chart, view]);

  // A change of view fades the dots from how they were drawn to how they are now
  const [fading, setFading] = useState({ from: shown, to: shown });
  if (fading.to !== shown) setFading({ from: fading.to, to: shown });
  const fade = useSharedValue(1);
  // Before the picture is drawn with the new view, so it starts from the old one
  useLayoutEffect(() => {
    if (fading.from === fading.to) return;
    fade.set(0);
    fade.set(withTiming(1, { duration: reduced ? 0 : motion.base, easing: Easing.out(Easing.cubic) }));
  }, [fading, fade, reduced, motion.base]);

  const end = chart.dots.reduce((last, dot) => Math.max(last, dotRiseDelay(dot) + DOT_RISE.run), 0);
  const clock = useSharedValue(rise ? 0 : AT_REST);
  useEffect(() => {
    if (!rise) return;
    clock.set(withTiming(end, { duration: end, easing: Easing.linear }));
    // The opening only: from when the chart first appears
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const accent = colors.accent;
  const other = colors.textTertiary;
  // No callbacks inside the worklet: the React Compiler lifts them out, and the UI thread cannot call them
  const picture = useDerivedValue(() => {
    const t = clock.get();
    const f = fade.get();
    const { from, to } = fading;
    const blend = from.length === to.length;
    const recorder = Skia.PictureRecorder();
    const canvas = recorder.beginRecording(Skia.XYWHRect(0, 0, width, height));
    const mineInk = Skia.Paint();
    mineInk.setAntiAlias(true);
    mineInk.setColor(Skia.Color(accent));
    const otherInk = Skia.Paint();
    otherInk.setAntiAlias(true);
    otherInk.setColor(Skia.Color(other));
    for (let i = 0; i < to.length; i++) {
      // Milo's rise: in over 260 with a cubic ease-out, from 16 under its place
      const x = Math.min(1, Math.max(0, (t - dots.delay[i]) / DOT_RISE.run));
      const q = 1 - (1 - x) * (1 - x) * (1 - x);
      if (q <= 0) continue;
      const ink = dots.mine[i] ? mineInk : otherInk;
      ink.setAlphaf((blend ? from[i] + (to[i] - from[i]) * f : to[i]) * q);
      canvas.drawCircle(dots.x[i], dots.y[i] + (1 - q) * DOT_RISE.rise, RADIUS, ink);
    }
    return recorder.finishRecordingAsPicture();
  }, [dots, fading, accent, other, width, height]);

  return (
    <View
      style={{ height }}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
    >
      {width > 0 ? (
        <Canvas style={{ width, height }}>
          <Picture picture={picture} />
        </Canvas>
      ) : null}
    </View>
  );
});
