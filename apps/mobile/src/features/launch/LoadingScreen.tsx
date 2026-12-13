/**
 * The launch intro (the wizard, Milo's design): what the app shows from the moment it takes over
 * from the native splash until it hands off to the app.
 *
 * The splash is the knot alone, still, in the middle of the screen (app.json: the same picture at
 * the same size). This screen's first frame is exactly that, so nothing jumps when one gives way to
 * the other. Then the knot spins down into a puff, the wizard pops out of it with five cards, and
 * settles into his place as the "o" of the wordmark; if the app is still loading he shuffles his
 * cards; once it is ready he hops, throws his cards out and the app comes in under him
 * (wizardIntroFrame in @podpal/core, which says where everything is on every frame). With reduced
 * motion the knot cross-fades to his still wordmark.
 *
 * Every instance draws from one clock, so the screen can be mounted in more than one place in the
 * tree (before the fonts and after) and carry on from where it was. It plays once a launch.
 */
import {
  LAUNCH_INKS,
  LAUNCH_WORDMARK,
  launchWordmarkSize,
  wizardIntroFrame,
  wizardIntroLockupTop,
  wizardIntroStageGuess,
  type WizardCardColour,
  type WizardIntroFrame,
  type WizardIntroStage,
} from '@podpal/core';
import { Image } from 'expo-image';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useRef, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View, type LayoutChangeEvent, type TextStyle } from 'react-native';
import Animated, { makeMutable, useAnimatedStyle, useFrameCallback, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import Svg, { Path } from 'react-native-svg';

import { WIZARD_ART } from '@/features/launch/wizardArt';
import { makeStyles, useTheme } from '@/theme';
import { Knot, Text, useReducedMotion } from '@/ui';

/** The knot's box, as the splash draws it (the expo-splash-screen entry's imageWidth) */
export const KNOT_SIZE = 168;
/** Half the diagonal of the knot's box: the side of the square each drop is cut with */
const CUT = KNOT_SIZE / Math.SQRT2;

/**
 * How long the splash takes to fade away once it is told to go (expo-splash-screen's own default, said
 * here so both know it). The knot under it holds still for as long: on a device a knot that had already
 * begun to move showed through the fading splash as a second knot.
 */
export const SPLASH_FADE_MS = 400;
SplashScreen.setOptions({ duration: SPLASH_FADE_MS, fade: true });

/**
 * The intro's clock lives on the UI thread, so the app drawing itself on the JS thread under it never
 * stalls a frame. `armed`: a loading screen has drawn its knot. `origin`: when the splash's fade after
 * that is over, in the UI thread's frame clock (-1 until the first frame sees it armed). `readyMark`:
 * when the session became known, in the intro's own clock (-1 not yet, -2 known, waiting for the next
 * frame to stamp it). Every instance reads the same three, so they all carry on from where it was.
 */
const armed = makeMutable(false);
const origin = makeMutable(-1);
const readyMark = makeMutable(-1);
/** The intro has handed off: it does not play again this launch */
let over = false;

/** The knot is on screen: the splash can go, and the clock starts */
function knotDrawn() {
  armed.set(true);
  SplashScreen.hide();
}

/** The session is known: the intro hands off once its beat is over */
export function launchReady() {
  if (readyMark.get() === -1) readyMark.set(-2);
}

/** Whether the intro has handed off and gone */
export function launchOver(): boolean {
  return over;
}

/** The app under the intro, as it comes in: drawn by LaunchStage */
const home = makeMutable({ opacity: 1, translateY: 0 });

/** The app, under the launch intro: it fades in and rises into place as the intro hands off */
export function LaunchStage({ children }: { children: ReactNode }) {
  const style = useAnimatedStyle(() => {
    const { opacity, translateY } = home.get();
    return { opacity, transform: [{ translateY }] };
  });
  return <Animated.View style={[stageStyles.stage, style]}>{children}</Animated.View>;
}

const stageStyles = StyleSheet.create({ stage: { flex: 1 } });

/** Where each drop's cut is centred: the middle of the top, right, bottom and left edge of the knot's box */
const CUT_CENTRES = [
  { x: KNOT_SIZE / 2, y: 0 },
  { x: KNOT_SIZE, y: KNOT_SIZE / 2 },
  { x: KNOT_SIZE / 2, y: KNOT_SIZE },
  { x: 0, y: KNOT_SIZE / 2 },
];
/** Which way each drop parts: top, right, bottom, left */
const DROPS = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const;
const FIVE = [0, 1, 2, 3, 4];
/** The star off his hat: four points, bowed in */
const STAR = 'M0-10Q1.6-1.6 10 0Q1.6 1.6 0 10Q-1.6 1.6-10 0Q-1.6-1.6 0-10Z';
const BAR_WIDTH = 112;

type Frame = SharedValue<WizardIntroFrame>;

export function LoadingScreen({
  wordmark = true,
  onDone,
}: {
  /** False until the wordmark's font is there to draw it */
  wordmark?: boolean;
  /** The hand-off is over */
  onDone?: () => void;
}) {
  const styles = useStyles();
  const { name, colors } = useTheme();
  const still = useReducedMotion();
  const screen = useWindowDimensions();
  const em = launchWordmarkSize(screen.width);
  const knot = { x: screen.width / 2, y: screen.height / 2 };
  const lockupTop = wizardIntroLockupTop(knot.y, em);
  const guess = wizardIntroStageGuess(knot, em);
  const stage = useRef<WizardIntroStage>(guess);
  const frame = useSharedValue<WizardIntroFrame>(wizardIntroFrame(0, null, guess, still));
  const stageShared = useSharedValue<WizardIntroStage>(guess);
  const finished = useSharedValue(false);
  const lockupOrigin = useSharedValue(guess.pal.foot.x);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  }, [onDone]);

  // Where he sits as the "o": his slot in the laid-out wordmark
  const onSlot = (e: LayoutChangeEvent) => {
    const { x, y, width, height } = e.nativeEvent.layout;
    stage.current = { knot, pal: { width, height, foot: { x: x + width / 2, y: lockupTop + y + height } } };
    lockupOrigin.set(stage.current.pal.foot.x);
    stageShared.set(stage.current);
  };

  // Handed off: the app is here
  const finish = () => {
    over = true;
    done.current?.();
  };
  // Every frame, on the UI thread
  useFrameCallback(({ timestamp }) => {
    if (finished.get()) return;
    let elapsed = 0;
    if (armed.get()) {
      if (origin.get() < 0) origin.set(timestamp + SPLASH_FADE_MS);
      elapsed = Math.max(0, timestamp - origin.get());
    }
    if (readyMark.get() === -2) readyMark.set(elapsed);
    const ready = readyMark.get() >= 0 ? readyMark.get() : null;
    const f = wizardIntroFrame(elapsed, ready, stageShared.get(), still);
    frame.set(f);
    if (f.done) {
      finished.set(true);
      home.set({ opacity: 1, translateY: 0 });
      scheduleOnRN(finish);
      return;
    }
    if (ready !== null) home.set(f.home);
  });

  const word: TextStyle = {
    fontFamily: styles.word.fontFamily,
    fontSize: em,
    lineHeight: em * LAUNCH_WORDMARK.lineHeight,
    letterSpacing: em * LAUNCH_WORDMARK.letterSpacing,
    // Cream on the night canvas, the page's own ink by day, as the sign-in screen has it
    color: name === 'night' ? LAUNCH_INKS.cream : colors.textPrimary,
  };
  const pal = LAUNCH_WORDMARK.wizard;
  const mana: Record<WizardCardColour, string> = { w: colors.manaW, u: colors.manaU, b: colors.manaB, r: colors.manaR, g: colors.manaG };

  return (
    <IntroLayer frame={frame}>
      {/* The splash's knot, where the splash has it */}
      <SplashKnot frame={frame} />

      {/* The wordmark, laid out where he lands; its letters slide in round his slot */}
      <LockupRow frame={frame} origin={lockupOrigin} top={lockupTop}>
        <Letter frame={frame} which="p" show={wordmark} style={word}>
          P
        </Letter>
        <View
          onLayout={onSlot}
          style={{
            width: em * pal.width,
            height: em * pal.height,
            marginLeft: em * pal.before,
            marginRight: em * pal.after,
            // As on the sign-in screen: his foot sits `drop` below the baseline; the words' line reaches `descent` below it
            marginBottom: em * (LAUNCH_WORDMARK.descent - pal.drop),
          }}
        />
        <Letter frame={frame} which="rest" show={wordmark} style={word}>
          dPal
        </Letter>
      </LockupRow>
      <Bar frame={frame} x={knot.x} />
      <Ring frame={frame} />
      {FIVE.map((index) => (
        <Card key={index} index={index} frame={frame} mana={mana} />
      ))}
      <Pal frame={frame} />
      <Star frame={frame} />
    </IntroLayer>
  );
}

function IntroLayer({ frame, children }: { frame: Frame; children: ReactNode }) {
  const styles = useStyles();
  const fade = useAnimatedStyle(() => ({ opacity: frame.get().intro.opacity }));
  return (
    <Animated.View style={[styles.screen, fade]} accessibilityRole="progressbar" accessibilityLabel="Loading">
      {children}
    </Animated.View>
  );
}

/** The knot: whole it is exactly the splash's picture; as it puffs, its four drops part */
function SplashKnot({ frame }: { frame: Frame }) {
  const styles = useStyles();
  const box = useAnimatedStyle(() => {
    const { knot } = frame.get();
    return { opacity: knot.opacity, transform: [{ rotate: `${knot.rotate}deg` }, { scale: knot.scale }] };
  });
  const whole = useAnimatedStyle(() => ({ opacity: frame.get().knot.part === 0 ? 1 : 0 }));
  return (
    <Animated.View style={[styles.knot, box]}>
      {[0, 1, 2, 3].map((index) => (
        <Petal key={index} index={index} frame={frame} />
      ))}
      <Animated.View style={[StyleSheet.absoluteFill, whole]}>
        <Knot size={KNOT_SIZE} onDisplay={knotDrawn} />
      </Animated.View>
    </Animated.View>
  );
}

/**
 * One drop: the knot's picture cut to a quarter (top, right, bottom, left). The cut is a square
 * stood on its corner over that edge of the box, one corner on the knot's middle; the picture
 * inside is turned back upright and put where the whole knot is.
 */
function Petal({ index, frame }: { index: number; frame: Frame }) {
  const styles = useStyles();
  const centre = CUT_CENTRES[index];
  const [dx, dy] = DROPS[index];
  const animated = useAnimatedStyle(() => {
    const { part } = frame.get().knot;
    return { opacity: part === 0 ? 0 : 1, transform: [{ translateX: dx * part }, { translateY: dy * part }] };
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

/** The wordmark's line, the width of the screen; it scales about his feet as it lifts away */
function LockupRow({ frame, origin, top, children }: { frame: Frame; origin: SharedValue<number>; top: number; children: ReactNode }) {
  const styles = useStyles();
  const { width } = useWindowDimensions();
  const middle = width / 2;
  // A view scales about its middle, so it is moved to put his feet there and back
  const animated = useAnimatedStyle(() => {
    const { lockup } = frame.get();
    const shift = origin.get() - middle;
    return { opacity: lockup.opacity, transform: [{ translateX: shift }, { scale: lockup.scale }, { translateX: -shift }] };
  });
  return <Animated.View style={[styles.lockup, { top }, animated]}>{children}</Animated.View>;
}

function Letter({ frame, which, show, style, children }: { frame: Frame; which: 'p' | 'rest'; show: boolean; style: TextStyle; children: string }) {
  const animated = useAnimatedStyle(() => {
    const letter = which === 'p' ? frame.get().letters.p : frame.get().letters.rest;
    return { opacity: show ? letter.opacity : 0, transform: [{ translateX: letter.x }] };
  });
  return (
    <Animated.View style={animated}>
      <Text style={style} accessible={false}>
        {children}
      </Text>
    </Animated.View>
  );
}

/** The orange bar under him, centred where the knot was */
function Bar({ frame, x }: { frame: Frame; x: number }) {
  const styles = useStyles();
  const track = useAnimatedStyle(() => {
    const { bar, lockup } = frame.get();
    return { top: bar.y, opacity: bar.opacity * lockup.opacity };
  });
  const fill = useAnimatedStyle(() => {
    const { bar } = frame.get();
    return { transform: [{ translateX: bar.from * BAR_WIDTH }, { scaleX: Math.max(0, bar.to - bar.from) }] };
  });
  return (
    <Animated.View style={[styles.bar, { left: x - BAR_WIDTH / 2 }, track]}>
      <Animated.View style={[styles.fill, fill]} />
    </Animated.View>
  );
}

/** The ring round the puff as he pops */
function Ring({ frame }: { frame: Frame }) {
  const styles = useStyles();
  const animated = useAnimatedStyle(() => {
    const { ring } = frame.get();
    if (!ring) return { opacity: 0 };
    return {
      opacity: ring.opacity,
      width: ring.radius * 2,
      height: ring.radius * 2,
      borderRadius: ring.radius,
      borderWidth: ring.width,
      transform: [{ translateX: ring.x - ring.radius }, { translateY: ring.y - ring.radius }],
    };
  });
  return <Animated.View style={[styles.ring, animated]} />;
}

/** One of his cards in flight, in his ink and cream round its colour */
function Card({ index, frame, mana }: { index: number; frame: Frame; mana: Record<WizardCardColour, string> }) {
  const styles = useStyles();
  const animated = useAnimatedStyle(() => {
    const card = frame.get().cards[index];
    if (!card) return { opacity: 0 };
    return {
      opacity: card.opacity,
      width: card.width,
      height: card.height,
      backgroundColor: mana[card.colour],
      transform: [{ translateX: card.x - card.width / 2 }, { translateY: card.y - card.height / 2 }, { rotate: `${card.rotate}deg` }],
    };
  });
  return <Animated.View style={[styles.card, animated]} />;
}

/** Him: his picture and, over it, the two sparkles off his hat, which twinkle on their own. He turns and scales from his feet. */
function Pal({ frame }: { frame: Frame }) {
  const styles = useStyles();
  const body = useAnimatedStyle(() => {
    const { pal } = frame.get();
    return {
      opacity: pal.visible ? pal.opacity : 0,
      width: pal.width,
      height: pal.height,
      transform: [
        { translateX: pal.x - pal.width / 2 },
        { translateY: pal.y - pal.height },
        { rotate: `${pal.rotate}deg` },
        { scaleX: pal.scale * pal.scaleX },
        { scaleY: pal.scale * pal.scaleY },
      ],
    };
  });
  const sparkles = useAnimatedStyle(() => {
    const { sparkles: s } = frame.get();
    return { transform: [{ rotate: `${s.rotate}deg` }, { scale: s.scale }] };
  });
  return (
    <Animated.View style={[styles.pal, body]}>
      <Image source={WIZARD_ART.base} style={StyleSheet.absoluteFill} />
      <Animated.View style={[StyleSheet.absoluteFill, styles.sparkles, sparkles]}>
        <Image source={WIZARD_ART.sparkles} style={StyleSheet.absoluteFill} />
      </Animated.View>
    </Animated.View>
  );
}

/** The accent star that flicks off his hat */
function Star({ frame }: { frame: Frame }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const animated = useAnimatedStyle(() => {
    const { star } = frame.get();
    if (!star) return { opacity: 0 };
    return {
      opacity: 1,
      width: star.size,
      height: star.size,
      transform: [{ translateX: star.x - star.size / 2 }, { translateY: star.y - star.size / 2 }, { rotate: `${star.rotate}deg` }, { scale: star.scale }],
    };
  });
  return (
    <Animated.View style={[styles.star, animated]}>
      <Svg width="100%" height="100%" viewBox="-12 -12 24 24" style={styles.overflow}>
        <Path d={STAR} fill="none" stroke={LAUNCH_INKS.palCream} strokeWidth={5} strokeLinejoin="round" />
        <Path d={STAR} fill={colors.accent} stroke={LAUNCH_INKS.palInk} strokeWidth={2} strokeLinejoin="round" />
      </Svg>
    </Animated.View>
  );
}

const useStyles = makeStyles(({ colors, type }) => ({
  screen: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 2000,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bgCanvas,
  },
  knot: { width: KNOT_SIZE, height: KNOT_SIZE },
  petal: { position: 'absolute', top: 0, left: 0, width: KNOT_SIZE, height: KNOT_SIZE },
  cut: { position: 'absolute', width: CUT, height: CUT, overflow: 'hidden', transform: [{ rotate: '45deg' }] },
  uncut: { position: 'absolute', width: KNOT_SIZE, height: KNOT_SIZE, transform: [{ rotate: '-45deg' }] },
  // PodPal, with his slot for its "o" (sizes from @podpal/core LAUNCH_WORDMARK), laid out as the sign-in screen has it
  lockup: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center' },
  word: { fontFamily: type.life.fontFamily },
  bar: { position: 'absolute', width: BAR_WIDTH, height: 3, overflow: 'hidden', borderRadius: 2, backgroundColor: colors.lineSubtle },
  fill: { width: '100%', height: '100%', backgroundColor: colors.accent, transformOrigin: 'left' },
  ring: { position: 'absolute', top: 0, left: 0, width: 0, height: 0, borderColor: colors.manaW },
  card: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 0,
    height: 0,
    borderRadius: 3,
    borderWidth: 2,
    borderColor: LAUNCH_INKS.palInk,
    boxShadow: `0 0 0 2px ${LAUNCH_INKS.palCream}`,
  },
  pal: { position: 'absolute', top: 0, left: 0, transformOrigin: '50% 100%' },
  sparkles: { transformOrigin: '82% 22%' },
  star: { position: 'absolute', top: 0, left: 0, width: 0, height: 0 },
  overflow: { overflow: 'visible' },
}));
