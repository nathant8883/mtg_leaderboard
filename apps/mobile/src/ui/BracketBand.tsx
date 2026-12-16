import { bandSegments, bracketLabel, POWER_BANDS, POWER_LAND, powerLeft, powerText, type BandSegment } from '@podpal/core';
import { useEffect, type ReactNode } from 'react';
import { View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { isSharedValue, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';

import { makeStyles, useTheme } from '@/theme';
import { easeStandard, useReducedMotion } from '@/ui/internal/motion';
import { Press } from '@/ui/internal/Press';
import { mix } from '@/ui/internal/util';
import { Text } from '@/ui/Text';

export interface BracketBandProps {
  /** What stands on the band, above its five brackets: the pod's pile of art. Laid out against the band's width. */
  children?: ReactNode;
  /** The bracket lit, in the accent. */
  lit?: number | null;
  /** The lit bracket red (`under`) or blue (`over`) in place of the accent: a deck's power under or over its list's
   *  rules bracket, as Power's sash */
  litTone?: 'under' | 'over' | null;
  /** A small caret above the band at a power, 1 to 10: a deck's score. */
  caret?: number | null;
  /** A dotted tick under the track (where a precon sits), with its word. */
  mark?: number | null;
  markLabel?: string;
  /** `s` 22 high (the pod map) | `m` 26 high (a deck's Power tab). Default `s`. */
  size?: 's' | 'm';
  /** The landing, in ms from its start: a number holds it at that moment; a shared value plays it on the UI
   *  thread as the value runs. Leave it out for the band at rest. */
  elapsed?: number | SharedValue<number>;
  /** A bracket chosen on the band (a filter): drawn lit, the others plain. */
  selected?: number | null;
  /** Makes each bracket a button: a tap gives its number. */
  onPressBracket?: (bracket: number) => void;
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
  return ease((t - POWER_LAND.caretFrom) / POWER_LAND.caretMs);
}

/** The 1 to 10 power track cut into the five brackets, each with its even share: one bracket lit, a caret at a
 *  score above it (or whatever stands on it) and the precons' tick below. */
export function BracketBand({
  children,
  lit = null,
  litTone = null,
  caret = null,
  mark = null,
  markLabel = 'Precons',
  size = 's',
  elapsed,
  selected = null,
  onPressBracket,
  style,
}: BracketBandProps) {
  const styles = useStyles();
  const own = useSharedValue(typeof elapsed === 'number' ? elapsed : AT_REST);
  const shared = isSharedValue<number>(elapsed) ? elapsed : null;
  useEffect(() => {
    if (!shared) own.set(typeof elapsed === 'number' ? elapsed : AT_REST);
  }, [elapsed, own, shared]);
  const t = shared ?? own;
  const width = useSharedValue(0);
  const hasCaret = caret != null && Number.isFinite(caret);
  const target = hasCaret ? powerLeft(caret) : 0;
  const segments = bandSegments(lit);
  const m = size === 'm';

  const onLayout = (event: LayoutChangeEvent) => {
    width.set(event.nativeEvent.layout.width);
  };

  const caretAt = useAnimatedStyle(() => {
    const now = t.get();
    return {
      opacity: now >= POWER_LAND.caretFrom ? 1 : 0,
      transform: [{ translateX: (width.get() * target * run(now)) / 100 }],
    };
  });

  const words = [hasCaret ? `Power ${powerText(caret)}` : '', lit != null ? bracketLabel(lit) : ''].filter(Boolean).join(', ');
  // With a caret the band says what it shows; with brackets to press, those are read; otherwise the screen says it in its own words
  const hidden = { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' } as const;
  const a11y = hasCaret
    ? ({ accessible: true, accessibilityRole: 'image', accessibilityLabel: words || 'Power' } as const)
    : onPressBracket
      ? {}
      : hidden;

  return (
    <View style={[hasCaret && styles.withCaret, style]} {...a11y}>
      {children != null ? <View style={styles.on}>{children}</View> : null}
      <View style={[styles.segs, m && styles.segsM]} onLayout={onLayout}>
        {segments.map((segment) => (
          <Segment
            key={segment.bracket}
            segment={segment}
            target={target}
            t={t}
            m={m}
            chosen={selected != null && segment.bracket === selected}
            tone={litTone}
            onPress={onPressBracket}
          />
        ))}
        {hasCaret ? <Animated.View style={[styles.caret, caretAt]} pointerEvents="none" /> : null}
      </View>
      <View style={[styles.axis, hasCaret && styles.axisCaret]} pointerEvents="none" {...(onPressBracket ? hidden : null)}>
        <Text style={[styles.axisLabel, m && styles.axisLabelM]}>1</Text>
        {mark != null && Number.isFinite(mark) ? (
          <View style={[styles.mark, hasCaret && styles.markCaret, { left: `${powerLeft(mark)}%` }]}>
            {[0, 1, 2, 3].map((step) => (
              <View key={step} style={styles.markDot} />
            ))}
            <Text style={[styles.markLabel, m && styles.markLabelM]} numberOfLines={1}>
              {markLabel}
            </Text>
          </View>
        ) : null}
        <Text style={[styles.axisLabel, m && styles.axisLabelM]}>10</Text>
      </View>
    </View>
  );
}

interface SegmentProps {
  segment: BandSegment;
  target: number;
  t: SharedValue<number>;
  m: boolean;
  /** The bracket chosen on the band */
  chosen: boolean;
  tone: 'under' | 'over' | null;
  onPress?: (bracket: number) => void;
}

function Segment({ segment, target, t, m, chosen, tone, onPress }: SegmentProps) {
  const styles = useStyles();
  const { colors, motion } = useTheme();
  const reduced = useReducedMotion();
  const lit = segment.state === 'lit';
  const litFill = lit && tone === 'under' ? colors.signalLoss : lit && tone === 'over' ? colors.manaU : colors.accent;
  const rest = lit || chosen ? { fill: litFill, ink: colors.textInverse } : { fill: colors.bgRaised, ink: colors.textTertiary };
  // A bracket to press changes its look as it is chosen
  const change = onPress ? (reduced ? 0 : motion.quick) : 0;
  const raised = colors.bgRaised;
  const tertiary = colors.textTertiary;
  const passing = mix(colors.accent, colors.bgRaised, 0.45);
  const last = segment.bracket === POWER_BANDS[POWER_BANDS.length - 1].bracket;
  const { left, right } = segment;

  const fill = useAnimatedStyle(() => {
    const now = t.get();
    if (now >= POWER_LAND.settle) {
      const pulsing = lit && now < POWER_LAND.settle + POWER_LAND.pulseMs;
      const scale = pulsing ? 1 + POWER_LAND.pulseScale * Math.sin(((now - POWER_LAND.settle) / POWER_LAND.pulseMs) * Math.PI) : 1;
      return {
        backgroundColor: change > 0 ? withTiming(rest.fill, { duration: change, easing: easeStandard }) : rest.fill,
        transform: [{ scaleY: scale }],
      };
    }
    const x = target * run(now);
    const over = now >= POWER_LAND.caretFrom && x >= left && (x < right || (last && x <= right));
    return { backgroundColor: over ? passing : raised, transform: [{ scaleY: 1 }] };
  });
  const ink = useAnimatedStyle(() => {
    const color = t.get() >= POWER_LAND.settle ? rest.ink : tertiary;
    return { color: change > 0 ? withTiming(color, { duration: change, easing: easeStandard }) : color };
  });

  const body = (
    <Animated.View style={[styles.seg, onPress ? styles.segInPress : { flexGrow: segment.share }, fill]}>
      <Animated.Text style={[styles.segNumber, m && styles.segNumberM, ink]} allowFontScaling={false}>
        {segment.bracket}
      </Animated.Text>
    </Animated.View>
  );
  if (!onPress) return body;
  return (
    <Press
      onPress={() => onPress(segment.bracket)}
      label={`Bracket ${segment.bracket}`}
      state={{ selected: chosen }}
      hitSlop={BRACKET_SLOP}
      style={[styles.segPress, { flexGrow: segment.share }]}
    >
      {body}
    </Press>
  );
}

/** A bracket is 22 or 26 high: its touch reaches past it to 44. */
const BRACKET_SLOP = { top: 9, bottom: 9 };

const CARET_HALF = 7;
const CARET_HIGH = 9;

const useStyles = makeStyles(({ colors, radius, type }) => ({
  on: { marginBottom: 6 },
  // Room for the caret above the segments
  withCaret: { paddingTop: 12 },
  segs: { height: 22, flexDirection: 'row', gap: 3 },
  // m, the deck's band: 26 high, lining figures
  segsM: { height: 26 },
  seg: { flexBasis: 0, minWidth: 0, borderRadius: radius.xs, justifyContent: 'center' },
  segPress: { flexBasis: 0, minWidth: 0 },
  segInPress: { flexGrow: 1 },
  segNumber: { fontFamily: type.displayM.fontFamily, fontSize: 13, lineHeight: 22, textAlign: 'center', includeFontPadding: false },
  segNumberM: { fontSize: 15, lineHeight: 26, fontVariant: ['lining-nums'] },
  // A triangle pointing down at the score, drawn with borders
  caret: {
    position: 'absolute',
    left: -CARET_HALF,
    top: -12,
    width: 0,
    height: 0,
    borderLeftWidth: CARET_HALF,
    borderRightWidth: CARET_HALF,
    borderTopWidth: CARET_HIGH,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: colors.textPrimary,
  },
  axis: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  axisCaret: { marginTop: 10 },
  axisLabel: { fontFamily: type.title.fontFamily, fontSize: 11, lineHeight: 11, color: colors.textTertiary, fontVariant: ['tabular-nums'] },
  axisLabelM: { lineHeight: 12, fontVariant: ['lining-nums'] },
  mark: { position: 'absolute', top: -4, height: 16, marginLeft: -1, gap: 2 },
  markCaret: { top: -8 },
  markDot: { width: 2, height: 2, borderRadius: 1, backgroundColor: colors.textTertiary },
  markLabel: { position: 'absolute', left: 8, top: 3, width: 80, fontFamily: type.label.fontFamily, fontSize: 11, lineHeight: 11, color: colors.textTertiary },
  markLabelM: { lineHeight: 12 },
}));
