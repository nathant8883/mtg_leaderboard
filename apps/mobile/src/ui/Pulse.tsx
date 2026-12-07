import {
  countUp,
  identityColors,
  pulseBar,
  pulseReducedMotion,
  pulseTimeline,
  PULSE_BAR_MS,
  PULSE_BAR_STAGGER_MS,
  PULSE_COUNT_MS,
  PULSE_GLIDE_MS,
  PULSE_STEP_MS,
  type PulseFrame,
} from '@podpal/core';
import { createContext, use, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

import { makeStyles, useTheme } from '@/theme';
import { Art } from '@/ui/Art';
import { Avatar } from '@/ui/Avatar';
import type { ManaColors } from '@/ui/helpers';
import { useReducedMotion } from '@/ui/internal/motion';
import { Press, type PressTarget } from '@/ui/internal/Press';
import { alpha, artDeep, clamp, elevationStyle, MINUS, onArt } from '@/ui/internal/util';
import { ManaPips, ManaSymbol } from '@/ui/Mana';
import { Text } from '@/ui/Text';

/**
 * The line at the foot of a card. A string is plain words. The object form sets one part
 * in bold; when that part is a number it counts up with the card.
 */
export type PulseFoot = string | { before?: string; strong: string | number; after?: string };

interface PulseCardBase extends Pick<PressTarget, 'onPress' | 'href'> {
  /** List key. Default: the title and position. */
  key?: string;
  /** What the card is about: "Games", "Most games". Every figure on the card reads under it. */
  title: string;
  foot?: PulseFoot;
}

/** A big figure: Games, 43. */
export interface PulseFigureCard extends PulseCardBase {
  kind: 'figure';
  value: number;
  prefix?: string;
  suffix?: string;
}

/** A player's face beside a figure: Most games, Owen, 36. */
export interface PulseAvatarCard extends PulseCardBase {
  kind: 'avatar';
  name: string;
  src?: string | readonly string[] | null;
  value: number;
  prefix?: string;
  suffix?: string;
}

/** A deck's art behind its name: Most played deck. */
export interface PulseArtCard extends PulseCardBase {
  kind: 'art';
  art?: string | null;
  headline: string;
}

/** Bars beside a word: Pod balance, Even. */
export interface PulseBalanceCard extends PulseCardBase {
  kind: 'balance';
  /** One bar per player, each 0 to 1 of the full height. They grow as the card arrives. */
  bars: readonly number[];
  headline: string;
}

/** A player's face beside a signed figure in the gain or loss colour: Climbing, Theo, +42. */
export interface PulseClimbingCard extends PulseCardBase {
  kind: 'climbing';
  name: string;
  src?: string | readonly string[] | null;
  /** The change. Positive climbs. */
  value: number;
}

/** One big mana symbol beside a figure: Top colour, blue, 31%. */
export interface PulseManaCard extends PulseCardBase {
  kind: 'mana';
  /** One colour letter: W, U, B, R, G or C. */
  color: string;
  value: number;
  /** Default "%". */
  suffix?: string;
}

/** A name beside a row of mana symbols: Top identity, Esper. */
export interface PulseIdentityCard extends PulseCardBase {
  kind: 'identity';
  headline: string;
  colors: ManaColors;
}

export type PulseCardData =
  | PulseFigureCard
  | PulseAvatarCard
  | PulseArtCard
  | PulseBalanceCard
  | PulseClimbingCard
  | PulseManaCard
  | PulseIdentityCard;

/** The card is 158 wide and the rail's gap is 10, so the strip moves 168 a card, as in the mock. */
const CARD_WIDTH = 158;
const CARD_GAP = 10;
const CARD_STEP = CARD_WIDTH + CARD_GAP;

/** Where the strip's timeline is right now. The strip writes frames; figures, bars, the rail and the dots read them. */
interface PulseClock {
  get: () => PulseFrame;
  set: (frame: PulseFrame) => void;
  subscribe: (listener: () => void) => () => void;
}

function createClock(initial: PulseFrame): PulseClock {
  let frame = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => frame,
    set: (next) => {
      frame = next;
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/** Inside a strip: its clock and which card this is. Outside one a card shows its final figures. */
const ClockContext = createContext<{ clock: PulseClock; index: number } | null>(null);

const noSubscription = () => () => {};

/** A figure that counts up to `to` as its card arrives. Alone it is simply the number. */
function Count({ to }: { to: number }) {
  const driven = use(ClockContext);
  const whole = Math.round(Math.abs(to));
  const read = () => (driven ? countUp(whole, driven.clock.get().cards[driven.index]?.progress ?? 1) : whole);
  // Re-renders only when the number it shows changes
  return useSyncExternalStore(driven?.clock.subscribe ?? noSubscription, read, read);
}

/** One bar of the balance card: grows from the bottom as its card arrives. */
function Bar({ at, height }: { at: number; height: number }) {
  const styles = useStyles();
  const driven = use(ClockContext);
  const grow = useSharedValue(driven ? pulseBar(driven.clock.get().cards[driven.index]?.elapsed ?? Infinity, at) : 1);
  useEffect(() => {
    if (!driven) {
      grow.set(1);
      return;
    }
    const draw = () => grow.set(pulseBar(driven.clock.get().cards[driven.index]?.elapsed ?? Infinity, at));
    draw();
    return driven.clock.subscribe(draw);
  }, [driven, at, grow]);
  const motion = useAnimatedStyle(() => ({ transform: [{ scaleY: grow.get() }] }));
  return <Animated.View style={[styles.bar, { height: `${Math.round(clamp(height, 0, 1) * 100)}%` }, motion]} />;
}

function sign(value: number): string {
  return value > 0 ? '+' : value < 0 ? MINUS : '';
}

function Foot({ foot, onArt: light }: { foot: PulseFoot | undefined; onArt: boolean }) {
  const styles = useStyles();
  if (foot == null) return null;
  const base = [styles.foot, light && styles.onArtSoft];
  if (typeof foot === 'string') {
    return (
      <Text style={base} numberOfLines={1}>
        {foot}
      </Text>
    );
  }
  return (
    <Text style={base} numberOfLines={1}>
      {foot.before}
      <Text style={[styles.footStrong, light && styles.onArt]}>{typeof foot.strong === 'number' ? <Count to={foot.strong} /> : foot.strong}</Text>
      {foot.after}
    </Text>
  );
}

function Middle({ card }: { card: PulseCardData }) {
  const styles = useStyles();
  const { colors } = useTheme();
  switch (card.kind) {
    case 'figure':
      return (
        <Text style={styles.value}>
          {card.prefix}
          {card.value < 0 ? MINUS : null}
          <Count to={card.value} />
          {card.suffix}
        </Text>
      );
    case 'avatar':
      return (
        <>
          <Avatar name={card.name} src={card.src} decorative />
          <Text style={styles.valueM}>
            {card.prefix}
            {card.value < 0 ? MINUS : null}
            <Count to={card.value} />
            {card.suffix}
          </Text>
        </>
      );
    case 'climbing':
      return (
        <>
          <Avatar name={card.name} src={card.src} decorative />
          <Text style={[styles.valueM, card.value > 0 && { color: colors.signalGain }, card.value < 0 && { color: colors.signalLoss }]}>
            {sign(card.value)}
            <Count to={card.value} />
          </Text>
        </>
      );
    case 'art':
      return (
        <Text style={[styles.valueS, styles.onArt, styles.shrink]} numberOfLines={2}>
          {card.headline}
        </Text>
      );
    case 'balance':
      return (
        <>
          <View style={styles.bars}>
            {card.bars.map((bar, index) => (
              <Bar key={index} at={index} height={bar} />
            ))}
          </View>
          <Text style={styles.valueM}>{card.headline}</Text>
        </>
      );
    case 'mana':
      return (
        <>
          <ManaSymbol color={identityColors(card.color)[0]} size={40} />
          <Text style={styles.valueM}>
            <Count to={card.value} />
            {card.suffix ?? '%'}
          </Text>
        </>
      );
    case 'identity':
      return (
        <>
          <Text style={[styles.valueS, styles.shrink]} numberOfLines={2}>
            {card.headline}
          </Text>
          <ManaPips colors={card.colors} size={18} />
        </>
      );
  }
}

/** What a screen reader says for a card: its title and its final figures. */
function cardLabel(card: PulseCardData): string {
  const foot = card.foot == null ? '' : typeof card.foot === 'string' ? card.foot : `${card.foot.before ?? ''}${card.foot.strong}${card.foot.after ?? ''}`;
  const middle =
    card.kind === 'art' || card.kind === 'balance' || card.kind === 'identity'
      ? card.headline
      : card.kind === 'climbing'
        ? `${sign(card.value)}${Math.abs(card.value)}`
        : `${'prefix' in card ? (card.prefix ?? '') : ''}${card.value}${card.kind === 'mana' ? (card.suffix ?? '%') : (card.suffix ?? '')}`;
  return [card.title, middle, foot].filter(Boolean).join(', ');
}

export interface PulseCardProps {
  card: PulseCardData;
  style?: StyleProp<ViewStyle>;
}

/** One titled card of the home stats strip. Alone it shows its final figures; `PulseStrip` makes them move. */
export function PulseCard({ card, style }: PulseCardProps) {
  const styles = useStyles();
  const { name } = useTheme();
  const light = card.kind === 'art';
  return (
    <Press onPress={card.onPress} href={card.href} scale={0.98} label={cardLabel(card)} plainRole="text" style={[styles.card, elevationStyle(name, 1), style]}>
      {light ? (
        <Art
          src={card.art}
          position={{ top: '25%', left: '50%' }}
          scrim={`linear-gradient(180deg, ${alpha(artDeep, 0.55)} 0%, ${alpha(artDeep, 0.2)} 40%, ${alpha(artDeep, 0.9)} 100%)`}
          style={[StyleSheet.absoluteFill, styles.cardArt]}
        />
      ) : null}
      <Text style={[styles.title, light && styles.onArtSoft]} numberOfLines={1}>
        {card.title}
      </Text>
      <View style={styles.middle}>
        <Middle card={card} />
      </View>
      <Foot foot={card.foot} onArt={light} />
    </Press>
  );
}

function Dots({ count, active }: { count: number; active: number }) {
  const styles = useStyles();
  return (
    <View style={styles.dots} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {Array.from({ length: count }, (_, index) => (
        <View key={index} style={[styles.dot, index === active && styles.dotOn]} />
      ))}
    </View>
  );
}

function ClockDots({ clock, count }: { clock: PulseClock; count: number }) {
  const read = () => clock.get().activeDot;
  return <Dots count={count} active={useSyncExternalStore(clock.subscribe, read, read)} />;
}

/** The rail when it is driven: shifted by the timeline, one card's step at a time. */
function GlidingRail({ clock, children, style }: { clock: PulseClock; children: ReactNode; style: StyleProp<ViewStyle> }) {
  const shift = useSharedValue(-clock.get().index * CARD_STEP);
  useEffect(() => {
    const draw = () => shift.set(-clock.get().index * CARD_STEP);
    draw();
    return clock.subscribe(draw);
  }, [clock, shift]);
  const motion = useAnimatedStyle(() => ({ transform: [{ translateX: shift.get() }] }));
  return <Animated.View style={[style, motion]}>{children}</Animated.View>;
}

export interface PulseStripProps {
  cards: readonly PulseCardData[];
  /** Runs past the page gutter so cards slide off the screen edge. Default true. */
  bleed?: boolean;
  /** Holds the strip at this many milliseconds after it appeared, instead of running: for stills and tests. */
  elapsed?: number;
  /** Names the strip for screen readers: "Pod stats". */
  label?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * The home stats strip: titled cards that glide along one at a time and loop, their figures
 * counting up and bars growing as each arrives, with dots underneath. Every frame comes from
 * `pulseTimeline` in @podpal/core. With reduced motion nothing glides: the figures are
 * final and the strip scrolls by hand.
 */
export function PulseStrip({ cards, bleed = true, elapsed, label, testID, style }: PulseStripProps) {
  const styles = useStyles();
  const { space } = useTheme();
  const reduced = useReducedMotion();
  const still = reduced && elapsed == null;
  const count = cards.length;

  // How many whole cards fit: a phone shows two
  const [visible, setVisible] = useState(2);
  const [handDot, setHandDot] = useState(0);
  const stops = pulseReducedMotion(count, { visible }).dots;
  const [clock] = useState(() => createClock(pulseTimeline(elapsed ?? 0, count, { visible: 2 })));

  const keys = cards.map((card, index) => card.key ?? `${card.title}-${index}`);
  // The same cards with new numbers keep the strip where it is
  const shape = cards.map((card, index) => `${keys[index]}:${card.kind}`).join('|');
  const mostBars = Math.max(0, ...cards.map((card) => (card.kind === 'balance' ? card.bars.length : 0)));
  // Figures and bars are busy for this long after their card arrives
  const busyMs = Math.max(PULSE_COUNT_MS, PULSE_BAR_MS + PULSE_BAR_STAGGER_MS * mostBars);

  useEffect(() => {
    if (still) {
      clock.set(pulseReducedMotion(count, { visible }));
      return;
    }
    if (elapsed != null) {
      clock.set(pulseTimeline(elapsed, count, { visible }));
      return;
    }
    // Running: a frame at a time while something moves, asleep until the next glide otherwise
    const started = performance.now();
    let frameRequest = 0;
    let wake: ReturnType<typeof setTimeout> | undefined;
    const tick = () => {
      const t = performance.now() - started;
      const frame = pulseTimeline(t, count, { visible });
      clock.set(frame);
      const glides = frame.dots > 1;
      const intoStep = t % PULSE_STEP_MS;
      const gliding = glides && intoStep >= PULSE_STEP_MS - PULSE_GLIDE_MS;
      const counting = frame.cards.some((card) => card.elapsed >= 0 && card.elapsed < busyMs);
      if (gliding || counting) {
        frameRequest = requestAnimationFrame(tick);
      } else if (glides) {
        wake = setTimeout(() => {
          frameRequest = requestAnimationFrame(tick);
        }, PULSE_STEP_MS - PULSE_GLIDE_MS - intoStep);
      }
    };
    tick();
    return () => {
      cancelAnimationFrame(frameRequest);
      clearTimeout(wake);
    };
  }, [clock, shape, count, visible, still, elapsed, busyMs]);

  const rail = cards.map((card, index) => (
    <ClockContext key={keys[index]} value={{ clock, index }}>
      <PulseCard card={card} />
    </ClockContext>
  ));
  const railStyle = [styles.rail, bleed && { paddingHorizontal: space.gutter }];

  return (
    <View
      style={[styles.strip, bleed && { marginHorizontal: -space.gutter }, style]}
      accessibilityLabel={label}
      testID={testID}
      onLayout={(event) => {
        const room = event.nativeEvent.layout.width - (bleed ? space.gutter * 2 : 0);
        const fit = Math.max(1, Math.floor((room + CARD_GAP) / CARD_STEP));
        if (fit !== visible) setVisible(fit);
      }}
    >
      {still ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          snapToInterval={CARD_STEP}
          decelerationRate="fast"
          contentContainerStyle={railStyle}
          scrollEventThrottle={32}
          onScroll={(event) => {
            const dot = clamp(Math.round(event.nativeEvent.contentOffset.x / CARD_STEP), 0, stops - 1);
            if (dot !== handDot) setHandDot(dot);
          }}
        >
          {rail}
        </ScrollView>
      ) : (
        <GlidingRail clock={clock} style={railStyle}>
          {rail}
        </GlidingRail>
      )}
      {stops > 1 ? still ? <Dots count={stops} active={handDot} /> : <ClockDots clock={clock} count={stops} /> : null}
    </View>
  );
}

const useStyles = makeStyles(({ colors, radius, type }) => ({
  strip: { overflow: 'hidden' },
  rail: { flexDirection: 'row', gap: CARD_GAP },
  card: {
    width: CARD_WIDTH,
    height: 128,
    flexShrink: 0,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: radius.md,
    backgroundColor: colors.bgSurface,
    overflow: 'hidden',
  },
  cardArt: { borderRadius: radius.md },
  title: { fontFamily: type.title.fontFamily, fontSize: 12, lineHeight: 16, color: colors.textTertiary },
  middle: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  value: { fontFamily: type.displayM.fontFamily, fontSize: 36, lineHeight: 42, letterSpacing: -0.36, color: colors.textPrimary, fontVariant: ['tabular-nums', 'lining-nums'] },
  valueM: { fontFamily: type.displayM.fontFamily, fontSize: 22, lineHeight: 28, color: colors.textPrimary, fontVariant: ['tabular-nums', 'lining-nums'] },
  valueS: { fontFamily: type.displayM.fontFamily, fontSize: 17, lineHeight: 20, color: colors.textPrimary },
  shrink: { flexShrink: 1 },
  foot: { fontFamily: type.label.fontFamily, fontSize: 12, lineHeight: 16, color: colors.textSecondary },
  footStrong: { fontFamily: type.title.fontFamily, color: colors.textPrimary },
  onArt: { color: onArt },
  onArtSoft: { color: alpha(onArt, 0.82) },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 4, width: 60, height: 34 },
  bar: { flex: 1, borderTopLeftRadius: 2, borderTopRightRadius: 2, backgroundColor: colors.textSecondary, transformOrigin: 'bottom' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 5, marginTop: 10 },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.lineStrong },
  dotOn: { width: 14, backgroundColor: colors.textSecondary },
}));
