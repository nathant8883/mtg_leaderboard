/**
 * The loading screen: what the app shows from the moment it takes over from the native
 * splash until fonts and the session are ready.
 *
 * The splash is the knot alone, still, in the middle of the screen (app.json: the same
 * picture at the same size). This screen's first frame is exactly that, so nothing jumps
 * when one gives way to the other; then the knot rises to where the design has it as the
 * wordmark and the orange bar come in under it, and its four drops bloom in turn, round
 * and round (loadingKnotAfterSplash in @podpal/core). With reduced motion it is the
 * design's still frame around the knot where the splash left it.
 *
 * Every instance draws from one clock, so the screen can be mounted in more than one
 * place in the tree and carry on from where it was.
 */
import { easeOutCubic, loadingKnotAfterSplash, loadingKnotStill, type LoadingKnotFrame } from '@podpal/core';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated';

import { makeStyles } from '@/theme';
import { Knot, Text, useReducedMotion } from '@/ui';

/** The knot's box, as the splash draws it (the expo-splash-screen entry's imageWidth) */
export const KNOT_SIZE = 168;
/** Half the diagonal of the knot's box: the side of the square each drop is cut with */
const CUT = KNOT_SIZE / Math.SQRT2;

/**
 * The design stands the knot, the wordmark and the bar together a little above the middle
 * of the screen; the splash has the knot in the middle. So the knot starts where the splash
 * left it and rises this far as the wordmark comes in under it.
 */
const RISE = 64.5;
const RISE_MS = 420;

/**
 * How long the splash takes to fade away once it is told to go (expo-splash-screen's own default, said
 * here so both know it). The knot under it holds still for as long: on a device a knot that had already
 * begun to rise showed through the fading splash as a second knot.
 */
export const SPLASH_FADE_MS = 400;
SplashScreen.setOptions({ duration: SPLASH_FADE_MS, fade: true });

/** When the app had the screen to itself: the splash's fade after the first time any loading screen drew its knot */
let takenOverAt: number | null = null;

function sinceTakeover(): number {
  return takenOverAt === null ? 0 : Math.max(0, performance.now() - takenOverAt);
}

function frameNow(): LoadingKnotFrame {
  return loadingKnotAfterSplash(sinceTakeover());
}

function riseNow(): number {
  return -RISE * easeOutCubic(sinceTakeover() / RISE_MS);
}

/**
 * Every drop is all the way in. A worklet of its own with a plain loop: a callback written
 * inside an animated style is lifted out of it by the React Compiler, and then it is an
 * ordinary function the UI thread cannot call (the screen came up as an error on a device).
 */
function knotWhole(petals: LoadingKnotFrame['petals']): boolean {
  'worklet';
  for (let index = 0; index < petals.length; index += 1) {
    if (petals[index].opacity < 1 || petals[index].scale !== 1) return false;
  }
  return true;
}

/** The knot is on screen: the splash can go, and the clock starts */
function knotDrawn() {
  takenOverAt ??= performance.now() + SPLASH_FADE_MS;
  SplashScreen.hide();
}

export function LoadingScreen({ wordmark = true }: { /** False until the wordmark's font is there to draw it */ wordmark?: boolean }) {
  const styles = useStyles();
  const still = useReducedMotion();
  const frame = useSharedValue<LoadingKnotFrame>(still ? loadingKnotStill() : frameNow());
  // With reduced motion the knot stays where the splash had it
  const rise = useSharedValue(still ? 0 : riseNow());

  useEffect(() => {
    if (still) {
      frame.set(loadingKnotStill());
      rise.set(0);
      return;
    }
    let request = 0;
    const draw = () => {
      frame.set(frameNow());
      rise.set(riseNow());
      request = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(request);
  }, [frame, rise, still]);

  const stack = useAnimatedStyle(() => ({ opacity: frame.get().opacity, transform: [{ translateY: rise.get() }] }));
  const glow = useAnimatedStyle(() => ({ opacity: frame.get().glow.opacity, transform: [{ scale: frame.get().glow.scale }] }));
  // Whole, the knot is one picture, exactly the splash's; the four cuts only show while a drop is on its way in
  const whole = useAnimatedStyle(() => ({ opacity: knotWhole(frame.get().petals) ? 1 : 0 }));
  const word = useAnimatedStyle(() => ({
    opacity: frame.get().wordmark.opacity,
    transform: [{ translateY: frame.get().wordmark.translateY }],
  }));
  const bar = useAnimatedStyle(() => ({ opacity: frame.get().bar.opacity }));
  const fill = useAnimatedStyle(() => ({ transform: [{ scaleX: frame.get().bar.fill }] }));

  return (
    <View style={styles.screen} accessibilityRole="progressbar" accessibilityLabel="Loading">
      <Animated.View style={[styles.stack, stack]}>
        <View style={styles.knot}>
          <Animated.View style={[styles.glow, glow]} />
          {[0, 1, 2, 3].map((index) => (
            <Petal key={index} index={index} frame={frame} />
          ))}
          <Animated.View style={[StyleSheet.absoluteFill, whole]}>
            <Knot size={KNOT_SIZE} onDisplay={knotDrawn} />
          </Animated.View>
        </View>
        {/* Hung under the knot, so the knot's own place is the middle of the screen, where the splash has it */}
        <View style={styles.under}>
          <Animated.View style={word}>
            <Text style={[styles.word, !wordmark && styles.hidden]} accessible={false}>
              PodPal
            </Text>
          </Animated.View>
          <Animated.View style={[styles.bar, bar]}>
            <Animated.View style={[styles.fill, fill]} />
          </Animated.View>
        </View>
      </Animated.View>
    </View>
  );
}

/** Where each drop's cut is centred: the middle of the top, right, bottom and left edge of the knot's box */
const CUT_CENTRES = [
  { x: KNOT_SIZE / 2, y: 0 },
  { x: KNOT_SIZE, y: KNOT_SIZE / 2 },
  { x: KNOT_SIZE / 2, y: KNOT_SIZE },
  { x: 0, y: KNOT_SIZE / 2 },
];

/**
 * One drop: the knot's picture cut to a quarter (top, right, bottom, left). The cut is a
 * square stood on its corner over that edge of the box, one corner on the knot's middle;
 * the picture inside is turned back upright and put where the whole knot is.
 */
function Petal({ index, frame }: { index: number; frame: SharedValue<LoadingKnotFrame> }) {
  const styles = useStyles();
  const centre = CUT_CENTRES[index];
  const animated = useAnimatedStyle(() => {
    const { petals } = frame.get();
    return { opacity: knotWhole(petals) ? 0 : petals[index].opacity, transform: [{ scale: petals[index].scale }] };
  });
  return (
    <Animated.View style={[styles.petal, animated]}>
      <View style={[styles.cut, { left: centre.x - CUT / 2, top: centre.y - CUT / 2 }]}>
        <View style={[styles.uncut, { left: CUT / 2 - centre.x, top: CUT / 2 - centre.y, transformOrigin: `${centre.x}px ${centre.y}px` }]}>
          <Knot size={KNOT_SIZE} />
        </View>
      </View>
    </Animated.View>
  );
}

const useStyles = makeStyles(({ colors, radius, type }) => ({
  screen: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 2000,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bgCanvas,
  },
  stack: { width: KNOT_SIZE, height: KNOT_SIZE },
  knot: { width: KNOT_SIZE, height: KNOT_SIZE },
  // A soft light behind the knot: a small disc of the accent that throws all of its light as a shadow
  glow: {
    position: 'absolute',
    left: KNOT_SIZE / 2 - 30,
    top: KNOT_SIZE / 2 - 30,
    width: 60,
    height: 60,
    borderRadius: radius.full,
    backgroundColor: colors.accentSoft,
    boxShadow: `0 0 56px 40px ${colors.accentSoft}`,
  },
  petal: { position: 'absolute', top: 0, left: 0, width: KNOT_SIZE, height: KNOT_SIZE },
  cut: { position: 'absolute', width: CUT, height: CUT, overflow: 'hidden', transform: [{ rotate: '45deg' }] },
  uncut: { position: 'absolute', width: KNOT_SIZE, height: KNOT_SIZE, transform: [{ rotate: '-45deg' }] },
  under: { position: 'absolute', top: KNOT_SIZE + 18, left: -KNOT_SIZE, right: -KNOT_SIZE, alignItems: 'center', gap: 24 },
  word: { fontFamily: type.life.fontFamily, fontSize: 44, lineHeight: 44, letterSpacing: -0.88, color: colors.textPrimary },
  hidden: { opacity: 0 },
  bar: { width: 112, height: 3, overflow: 'hidden', borderRadius: 2, backgroundColor: colors.lineSubtle },
  fill: { width: '100%', height: '100%', backgroundColor: colors.accent, transformOrigin: 'left' },
}));
