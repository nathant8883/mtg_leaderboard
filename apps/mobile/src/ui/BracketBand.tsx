import { bandSegments, bracketLabel, POWER_BANDS, POWER_LAND, powerLeft, powerText, type BandSegment } from '@podpal/core';
import { useEffect } from 'react';
import { View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { isSharedValue, useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated';

import { makeStyles, useTheme } from '@/theme';
import { mix } from '@/ui/internal/util';
import { Text } from '@/ui/Text';

export interface BracketBandDot {
  key: string;
  /** Power, 1 to 10 */
  value: number;
  /** Drawn larger and lighter: one of the viewer's decks */
  mine?: boolean;
}

export interface BracketBandProps {
  /** The needle: a power, 1 to 10. Without one there is no needle. */
  value?: number | null;
  /** The rules bracket, lit; the ones under it are drawn apart from the ones over it. */
  lit?: number | null;
  /** Decks above the track. */
  dots?: readonly BracketBandDot[];
  /** A dotted tick under the track (where a precon sits), with its word. */
  mark?: number | null;
  markLabel?: string;
  /** The landing, in ms from its start: a number holds it at that moment; a shared value plays it on the UI
   *  thread as the value runs. Leave it out for the band at rest. */
  elapsed?: number | SharedValue<number>;
  style?: StyleProp<ViewStyle>;
}

/** Past every moment of the landing: the band at rest. */
const AT_REST = 1e9;

// The landing's curve and moments, for the UI thread (the same as `powerLandFrame` in @podpal/core)
function ease(x: number): number {
  'worklet';
  const c = x < 0 ? 0 : x > 1 ? 1 : x;
  return 1 - (1 - c) * (1 - c) * (1 - c);
}

function run(t: number): number {
  'worklet';
  return ease((t - POWER_LAND.needleFrom) / POWER_LAND.needleMs);
}

/** The 1 to 10 power track cut into the five brackets: the rules bracket lit, the needle at the score, the
 *  pod's decks above and the precons' tick below. */
export function BracketBand({ value = null, lit = null, dots = [], mark = null, markLabel = 'Precons', elapsed, style }: BracketBandProps) {
  const styles = useStyles();
  const own = useSharedValue(typeof elapsed === 'number' ? elapsed : AT_REST);
  const shared = isSharedValue<number>(elapsed) ? elapsed : null;
  useEffect(() => {
    if (!shared) own.set(typeof elapsed === 'number' ? elapsed : AT_REST);
  }, [elapsed, own, shared]);
  const t = shared ?? own;
  const width = useSharedValue(0);
  const hasNeedle = value != null && Number.isFinite(value);
  const target = hasNeedle ? powerLeft(value) : 0;
  const segments = bandSegments(lit, value);

  const onLayout = (event: LayoutChangeEvent) => {
    width.set(event.nativeEvent.layout.width);
  };

  const needle = useAnimatedStyle(() => {
    const now = t.get();
    return {
      opacity: now >= POWER_LAND.needleFrom ? 1 : 0,
      transform: [{ translateX: (width.get() * target * run(now)) / 100 }],
    };
  });

  const words = [hasNeedle ? `Power ${powerText(value)}` : '', lit != null ? bracketLabel(lit) : ''].filter(Boolean).join(', ');

  return (
    <View style={style}>
      <View style={styles.band} onLayout={onLayout} accessible accessibilityRole="image" accessibilityLabel={words || 'Power'}>
        <View style={styles.pod}>
          {dots.map((dot, index) => (
            <Dot key={dot.key} dot={dot} index={index} t={t} />
          ))}
        </View>
        <View style={styles.segs}>
          {segments.map((segment) => (
            <Segment key={segment.bracket} segment={segment} target={target} t={t} />
          ))}
        </View>
        {hasNeedle ? (
          <Animated.View style={[styles.needle, needle]} pointerEvents="none">
            <View style={styles.needleHead} />
          </Animated.View>
        ) : null}
        {mark != null && Number.isFinite(mark) ? (
          <View style={[styles.mark, { left: `${powerLeft(mark)}%` }]} pointerEvents="none">
            {[0, 1, 2, 3].map((step) => (
              <View key={step} style={styles.markDot} />
            ))}
            <Text style={styles.markLabel} numberOfLines={1}>
              {markLabel}
            </Text>
          </View>
        ) : null}
      </View>
      <View style={styles.axis} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Text style={styles.axisLabel}>1</Text>
        <Text style={styles.axisLabel}>10</Text>
      </View>
    </View>
  );
}

function Dot({ dot, index, t }: { dot: BracketBandDot; index: number; t: SharedValue<number> }) {
  const styles = useStyles();
  const from = POWER_LAND.dotFrom + index * POWER_LAND.dotStagger;
  const fade = useAnimatedStyle(() => ({ opacity: ease((t.get() - from) / POWER_LAND.dotMs) }));
  return <Animated.View style={[styles.dot, dot.mine && styles.dotMine, { left: `${powerLeft(dot.value)}%` }, fade]} />;
}

function Segment({ segment, target, t }: { segment: BandSegment; target: number; t: SharedValue<number> }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const rest = {
    lit: { fill: colors.accent, ink: colors.textInverse },
    below: { fill: mix(colors.textSecondary, colors.bgRaised, 0.34), ink: colors.textSecondary },
    above: { fill: colors.bgRaised, ink: colors.textTertiary },
  }[segment.state];
  const raised = colors.bgRaised;
  const tertiary = colors.textTertiary;
  const passing = mix(colors.accent, colors.bgRaised, 0.45);
  const last = segment.bracket === POWER_BANDS[POWER_BANDS.length - 1].bracket;
  const { left, right, state } = segment;

  const fill = useAnimatedStyle(() => {
    const now = t.get();
    if (now >= POWER_LAND.settle) {
      const pulsing = state === 'lit' && now < POWER_LAND.settle + POWER_LAND.pulseMs;
      const scale = pulsing ? 1 + POWER_LAND.pulseScale * Math.sin(((now - POWER_LAND.settle) / POWER_LAND.pulseMs) * Math.PI) : 1;
      return { backgroundColor: rest.fill, transform: [{ scaleY: scale }] };
    }
    const x = target * run(now);
    const over = now >= POWER_LAND.needleFrom && x >= left && (x < right || (last && x <= right));
    return { backgroundColor: over ? passing : raised, transform: [{ scaleY: 1 }] };
  });
  const ink = useAnimatedStyle(() => ({ color: t.get() >= POWER_LAND.settle ? rest.ink : tertiary }));

  return (
    <Animated.View style={[styles.seg, { flexGrow: segment.share }, fill]}>
      <Animated.Text
        style={[styles.segNumber, segment.numberAt === 'start' ? styles.alignStart : segment.numberAt === 'end' ? styles.alignEnd : null, ink]}
        allowFontScaling={false}
      >
        {segment.bracket}
      </Animated.Text>
    </Animated.View>
  );
}

const DOT = 6;
const MINE = 10;
const HEAD = 12;

const useStyles = makeStyles(({ colors, radius, type }) => ({
  band: { height: 64 },
  pod: { position: 'absolute', left: 0, right: 0, top: 0, height: 14 },
  dot: { position: 'absolute', top: 4, width: DOT, height: DOT, marginLeft: -DOT / 2, borderRadius: DOT / 2, backgroundColor: colors.lineStrong },
  dotMine: { zIndex: 1, top: 2, width: MINE, height: MINE, marginLeft: -MINE / 2, borderRadius: MINE / 2, backgroundColor: colors.textSecondary },
  segs: { position: 'absolute', left: 0, right: 0, top: 20, height: 26, flexDirection: 'row', gap: 3 },
  seg: { flexBasis: 0, minWidth: 0, paddingHorizontal: 9, borderRadius: radius.xs, justifyContent: 'center' },
  segNumber: { fontFamily: type.displayM.fontFamily, fontSize: 15, lineHeight: 26, textAlign: 'center', fontVariant: ['lining-nums'] },
  alignStart: { textAlign: 'left' },
  alignEnd: { textAlign: 'right' },
  needle: {
    position: 'absolute',
    left: -2,
    top: 13,
    zIndex: 2,
    width: 4,
    height: 40,
    borderRadius: 2,
    backgroundColor: colors.textPrimary,
    boxShadow: `0 0 0 3px ${colors.bgCanvas}`,
  },
  needleHead: {
    position: 'absolute',
    top: -9,
    left: 2 - HEAD / 2,
    width: HEAD,
    height: HEAD,
    borderRadius: HEAD / 2,
    backgroundColor: colors.textPrimary,
    boxShadow: `0 0 0 3px ${colors.bgCanvas}`,
  },
  mark: { position: 'absolute', top: 48, height: 16, marginLeft: -1, gap: 2 },
  markDot: { width: 2, height: 2, borderRadius: 1, backgroundColor: colors.textTertiary },
  markLabel: { position: 'absolute', left: 8, top: 3, width: 80, fontFamily: type.label.fontFamily, fontSize: 11, lineHeight: 12, color: colors.textTertiary },
  axis: { flexDirection: 'row', justifyContent: 'space-between', marginTop: -12 },
  axisLabel: { fontFamily: type.title.fontFamily, fontSize: 11, lineHeight: 12, color: colors.textTertiary, fontVariant: ['lining-nums'] },
}));
