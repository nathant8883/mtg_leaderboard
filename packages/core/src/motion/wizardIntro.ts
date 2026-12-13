/**
 * The launch intro: the wizard. On the plain splash, five cards puff out of the middle and the
 * wizard pops out, big; the cards swirl back into his hands, his sparkles twinkle and a star
 * flicks off his hat; then he shrinks into his place as the "o" of the wordmark while the P and
 * the dPal slide in round him, and the orange bar fills. If the app isn't ready yet he shuffles,
 * a card hopping over his hat from hand to hand. When it is, he crouches, hops and throws his
 * cards out to the edges while the lockup lifts away and the app comes in under it.
 *
 * A pure port of the wizard direction in the design's screens/intro.html (Milo, 2026-12-13).
 * Feed it the milliseconds since the app's first frame (the splash's frame: the plain canvas
 * colour) and when the app became ready, in the same clock (null while
 * it isn't); draw what comes back. Distances are in points of a 390-wide phone at the
 * wordmark's full size and scale with the wordmark.
 */
import { clamp01, easeOutCubic } from './easing';

/** The quick path's beat, how long the finished wordmark holds after it, the slow path's loop, one hop of the loop, and the hand-off */
export const WIZARD_INTRO = {
  /**
   * Where the intro starts in Milo's timeline (its times below are his): at the cards puffing out, on
   * a plain screen. The knot's breath and spin he drew before that are gone, and so is the knot (Nathan,
   * 2026-12-13): the splash is the plain canvas colour now.
   */
  lead: 230,
  beat: 1100,
  hold: 500,
  loop: 1200,
  hop: 600,
  hand: 880,
  /** He arrives at this many times his wordmark size */
  big: 1.8,
  /** Reduced motion: the knot's cross-fade to the still wordmark, and the one to the app */
  stillIn: 200,
  stillOut: 240,
} as const;

/** His height in the wordmark at full size (78 × 1.06): the distances below are for this */
const FULL_HEIGHT = 82.68;
/** How far the top of the wordmark's line sits above the knot's middle, at full size */
const LOCKUP_ABOVE = 62;

/** Where things are on the screen, in the screen's points */
export interface WizardIntroStage {
  /** The knot's middle, where the splash (or the web's first paint) has it */
  knot: { x: number; y: number };
  /** His box in the wordmark, and his feet there: the middle of the bottom of his slot as the "o" */
  pal: { width: number; height: number; foot: { x: number; y: number } };
}

/** The top of the wordmark's line for a knot whose middle is at `knotY`, with the words `em` big */
export function wizardIntroLockupTop(knotY: number, em: number): number {
  return knotY - (LOCKUP_ABOVE * em) / 78;
}

/**
 * Where he will be before the wordmark has been laid out and measured: his box from the
 * wordmark's size, his feet at the bottom of a line hung where the lockup goes, a little left of
 * the middle as the P is narrower than the dPal. Only drawn until the real place is known.
 */
export function wizardIntroStageGuess(knot: { x: number; y: number }, em: number): WizardIntroStage {
  const width = em * 1.0125;
  const height = em * 1.06;
  return { knot, pal: { width, height, foot: { x: knot.x - em * 0.6, y: wizardIntroLockupTop(knot.y, em) + height } } };
}

export type WizardCardColour = 'w' | 'u' | 'b' | 'r' | 'g';
const COLOURS: readonly WizardCardColour[] = ['w', 'u', 'b', 'r', 'g'];

/** A drawn card in his style: his ink outline and cream rim round a mana colour */
export interface WizardIntroCard {
  /** Its middle */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Degrees, clockwise */
  rotate: number;
  colour: WizardCardColour;
  opacity: number;
}

export interface WizardIntroFrame {
  /** The splash's knot: turned (degrees) and scaled about its middle, each drop moved `part` out along its own side */
  knot: { opacity: number; scale: number; rotate: number; part: number };
  /** What else the first paint had round the knot (the web's still wordmark and bar): it goes as the knot does */
  splash: { opacity: number };
  /** The ring round the puff as he pops, in the white mana colour */
  ring: { x: number; y: number; radius: number; width: number; opacity: number } | null;
  /** Him: `x`, `y` are his feet and `width`, `height` his box in the wordmark; he scales (`scale` × `scaleX` / `scaleY`) and turns from his feet */
  pal: {
    visible: boolean;
    opacity: number;
    x: number;
    y: number;
    width: number;
    height: number;
    scale: number;
    scaleX: number;
    scaleY: number;
    rotate: number;
  };
  /** The two sparkles off his hat, turned and scaled about the big one (82% across, 22% down his box) */
  sparkles: { scale: number; rotate: number };
  cards: WizardIntroCard[];
  /** The accent star off his hat's tip: its middle, size (1 is 22pt at full size) and turn */
  star: { x: number; y: number; size: number; scale: number; rotate: number } | null;
  /** The wordmark's letters either side of him, moved along the line */
  letters: { p: { x: number; opacity: number }; rest: { x: number; opacity: number } };
  /** The whole lockup, words and bar, scaled about his feet' line as it lifts away */
  lockup: { opacity: number; scale: number };
  /** The orange bar under him: the top of its track, and the stretch of the track lit (fractions, 0-1) */
  bar: { y: number; opacity: number; from: number; to: number };
  /** The launch layer as a whole */
  intro: { opacity: number };
  /** The app under it, as it comes in */
  home: { opacity: number; translateY: number };
  /** The hand-off is over: take the launch layer away */
  done: boolean;
}

const seg = (t: number, a: number, b: number) => {
  'worklet';
  return clamp01((t - a) / (b - a));
};
const inOut = (x: number) => {
  'worklet';
  const k = clamp01(x);
  return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
};
const outBack = (x: number, c: number) => {
  'worklet';
  const k = clamp01(x) - 1;
  return 1 + (c + 1) * k * k * k + c * k * k;
};
const inBack = (x: number, c: number) => {
  'worklet';
  const k = clamp01(x);
  return (c + 1) * k * k * k - c * k * k;
};
const sinPi = (x: number) => {
  'worklet';
  return Math.sin(Math.PI * x);
};

// Every function the frame calls is a worklet: on the phones the intro runs on the UI thread, clear of the app's
// own work (the website ignores the directive). A worklet takes the functions it calls when it is defined, so
// each one here must come after everything it calls: defined below its caller, a function is undefined on the
// UI thread and the intro crashes the app (3.0.23)

/** When the wordmark has held after the beat: the hand-off can start, or the slow path's loop begins */
export const WIZARD_INTRO_SETTLED = WIZARD_INTRO.beat + WIZARD_INTRO.hold;

/** When the hand-off starts: the later of the wordmark having held and the app being ready */
export function wizardIntroHandoff(readyAt: number | null, still = false): number {
  'worklet';
  if (readyAt === null || !Number.isFinite(readyAt)) return Number.POSITIVE_INFINITY;
  return Math.max(still ? WIZARD_INTRO.stillIn : WIZARD_INTRO_SETTLED, readyAt);
}

/** The bar's track hangs 26pt under his feet */
function barTop(stage: WizardIntroStage): number {
  'worklet';
  return stage.pal.foot.y + 26 * (stage.pal.height / FULL_HEIGHT);
}

/** Reduced motion: the knot cross-fades to his still wordmark with a full bar, then to the app when it is ready */
function stillFrame(t: number, readyAt: number | null, stage: WizardIntroStage): WizardIntroFrame {
  'worklet';
  const { pal } = stage;
  const x = seg(t, 0, WIZARD_INTRO.stillIn);
  const H = wizardIntroHandoff(readyAt, true);
  const out = Number.isFinite(H) ? seg(t, H, H + WIZARD_INTRO.stillOut) : 0;
  return {
    knot: { opacity: 0, scale: 1, rotate: 0, part: 0 },
    splash: { opacity: 0 },
    ring: null,
    pal: { visible: true, opacity: x, x: pal.foot.x, y: pal.foot.y, width: pal.width, height: pal.height, scale: 1, scaleX: 1, scaleY: 1, rotate: 0 },
    sparkles: { scale: 1, rotate: 0 },
    cards: [],
    star: null,
    letters: { p: { x: 0, opacity: x }, rest: { x: 0, opacity: x } },
    lockup: { opacity: 1, scale: 1 },
    bar: { y: barTop(stage), opacity: x, from: 0, to: 1 },
    intro: { opacity: 1 - out },
    home: { opacity: out, translateY: 0 },
    done: Number.isFinite(H) && t >= H + WIZARD_INTRO.stillOut,
  };
}

function movingFrame(t: number, readyAt: number | null, stage: WizardIntroStage): WizardIntroFrame {
  'worklet';
  const { knot, pal } = stage;
  const u = pal.height / FULL_HEIGHT; // points scale with the wordmark
  const { loop, hop: HOP, hand: HAND_MS, big } = WIZARD_INTRO;
  const settled = WIZARD_INTRO_SETTLED;
  const H = wizardIntroHandoff(readyAt);
  const looping = t > settled && t < H;
  const card = (x: number, y: number, size: number, rotate: number, colour: WizardCardColour, opacity: number): WizardIntroCard => ({
    x,
    y,
    width: 17 * size * u,
    height: 24 * size * u,
    rotate,
    colour,
    opacity,
  });
  // The middle of his fan of cards, 22% of his height up from his feet
  const fan = (foot: { x: number; y: number }, scale: number) => ({ x: foot.x, y: foot.y - pal.height * scale * 0.22 });

  // 0-120 a breath; 120-270 the knot turns a quarter and shrinks into a puff, its drops parting
  const puff = seg(t, 120, 270);
  const knotFrame = {
    opacity: 0,
    scale: (1 - 0.06 * sinPi(seg(t, 0, 120))) * (1 - inBack(puff, 1.2)),
    rotate: 90 * inOut(puff),
    part: 10 * puff * u,
  };

  // 250-480 he pops out of the puff, big, centred where the knot was; 470-640 he lands with a squash
  const bigFoot = { x: knot.x, y: knot.y + (pal.height * big) / 2 };
  const pop = outBack(seg(t, 250, 480), 2.0);
  const landing = seg(t, 470, 640);
  const squash = sinPi(landing) * (1 - landing);
  const him = {
    visible: t >= 250,
    opacity: 1,
    x: bigFoot.x,
    y: bigFoot.y,
    width: pal.width,
    height: pal.height,
    scale: big * pop,
    scaleX: 1 + 0.1 * squash,
    scaleY: 1 - 0.12 * squash,
    rotate: -8 * (1 - seg(t, 250, 480)),
  };
  const sparkles = { scale: 1, rotate: 0 };
  const ringP = seg(t, 250, 540);
  const ring = t > 250 && t < 540 ? { x: knot.x, y: knot.y, radius: (30 + 100 * easeOutCubic(ringP)) * u, width: 4 * u, opacity: 1 - ringP } : null;

  // 230-400 five cards puff out of the knot; 400-640 they swirl back into his hands one after another, each with a bump
  const cards: WizardIntroCard[] = [];
  const bigFan = fan(bigFoot, big);
  for (let i = 0; i < 5; i += 1) {
    const angle = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
    const arrive = 520 + i * 30;
    if (t < 230 || t > arrive) continue;
    const outP = easeOutCubic(seg(t, 230, 400));
    const inP = inOut(seg(t, 400, arrive));
    const ox = knot.x + Math.cos(angle) * 96 * u * outP;
    const oy = knot.y + Math.sin(angle) * 96 * u * outP;
    const arc = sinPi(inP) * 40 * u;
    cards.push(
      card(
        ox + (bigFan.x - ox) * inP + arc * Math.cos(angle + Math.PI / 2),
        oy + (bigFan.y - oy) * inP + arc * Math.sin(angle + Math.PI / 2),
        1.5 * (1 - 0.3 * inP),
        ((angle * 180) / Math.PI + 90) * (1 - inP) + 400 * outP * (1 - inP),
        COLOURS[i],
        1,
      ),
    );
    if (t > arrive - 60) him.scaleY -= 0.05 * sinPi(seg(t, arrive - 60, arrive + 60));
  }
  for (let i = 0; i < 5; i += 1) {
    const arrive = 520 + i * 30;
    him.scaleY -= 0.05 * sinPi(seg(t, arrive, arrive + 90));
  }

  // 600-760 his sparkles twinkle; 610-840 a star flicks off his hat's tip
  const twinkle = seg(t, 600, 760);
  sparkles.scale = 1 + 0.4 * sinPi(twinkle);
  sparkles.rotate = 25 * sinPi(twinkle);
  const flick = seg(t, 610, 840);
  const star =
    flick > 0 && flick < 1
      ? {
          x: knot.x + pal.width * big * 0.4 + 26 * u * easeOutCubic(flick),
          y: knot.y - pal.height * big * 0.42 - 30 * u * easeOutCubic(flick),
          size: 22 * u,
          scale: sinPi(flick) * 1.2,
          rotate: 180 * flick,
        }
      : null;

  // 700-940 he shrinks into his place as the "o"; 760-960 the P and the dPal slide in round him
  const settle = inOut(seg(t, 700, 940));
  him.x = bigFoot.x + (pal.foot.x - bigFoot.x) * settle;
  him.y = bigFoot.y + (pal.foot.y - bigFoot.y) * settle;
  him.scale += (1 - big) * settle;
  const letters = {
    p: { x: (easeOutCubic(seg(t, 760, 940)) - 1) * 28 * u, opacity: easeOutCubic(seg(t, 760, 900)) },
    rest: { x: 28 * u * (1 - easeOutCubic(seg(t, 780, 960))), opacity: easeOutCubic(seg(t, 780, 920)) },
  };

  // 860-1100 the bar comes in and fills
  const bar = { y: barTop(stage), opacity: easeOutCubic(seg(t, 860, 960)), from: 0, to: easeOutCubic(seg(t, 880, 1100)) };
  const lockup = { opacity: 1, scale: 1 };
  let intro = 1;
  const home = { opacity: 0, translateY: 16 };

  if (looping) {
    // Slow: he shuffles. A card hops from one hand, over his hat, to the other every hop, the colours going
    // round; he leans with it, lifts a little as it leaves, and bumps as he catches it
    const n = Math.floor((t - settled) / HOP);
    const p = ((t - settled) % HOP) / HOP;
    const side = n % 2 ? -1 : 1;
    const fly = seg(p, 0, 0.7);
    const caught = seg(p, 0.7, 1);
    const hands = fan(pal.foot, 1);
    const from = hands.x + side * pal.width * 0.3;
    const to = hands.x - side * pal.width * 0.3;
    if (fly < 1) {
      cards.push(card(from + (to - from) * inOut(fly), hands.y - sinPi(fly) * pal.height * 1.55, 1.2, side * 360 * inOut(fly), COLOURS[n % 5], 1));
    }
    const bump = sinPi(caught) * (1 - caught * 0.5);
    const lift = sinPi(seg(p, 0, 0.25));
    him.scaleX = 1 + 0.07 * bump - 0.03 * lift;
    him.scaleY = 1 - 0.09 * bump + 0.04 * lift;
    him.rotate = side * 4 * sinPi(fly);
    sparkles.scale = 1 + 0.3 * bump;
    sparkles.rotate = 15 * bump * side;
    // The bar becomes a segment sweeping across
    const left = -0.36 + 1.36 * inOut(((t - settled) % loop) / loop);
    bar.from = Math.max(0, left);
    bar.to = Math.min(1, left + 0.36);
  }

  // The hand-off: a crouch, then he hops and throws his cards out to the edges; the lockup lifts away and the app settles in
  if (t >= H) {
    const crouch = sinPi(seg(t, H, H + 120));
    const hop = sinPi(seg(t, H + 100, H + 380));
    him.scaleX = 1 + 0.08 * crouch - 0.04 * hop;
    him.scaleY = 1 - 0.1 * crouch + 0.06 * hop;
    him.x = pal.foot.x;
    him.y = pal.foot.y - 22 * u * hop;
    him.rotate = 0;
    him.scale = 1;
    bar.from = 0;
    bar.to = 1;
    const hands = fan(pal.foot, 1);
    const thrown = easeOutCubic(seg(t, H + 120, H + 640));
    if (thrown > 0) {
      for (let i = 0; i < 5; i += 1) {
        const angle = -Math.PI * (0.9 - i * 0.2);
        cards.push(
          card(
            hands.x + Math.cos(angle) * 190 * u * thrown,
            hands.y + Math.sin(angle) * 190 * u * thrown - 22 * u * hop,
            1.2 + 0.6 * thrown,
            30 * (i - 2) + (120 * thrown * (i - 2)) / 2,
            COLOURS[i],
            1 - seg(t, H + 520, H + 840),
          ),
        );
      }
    }
    // The burst plays out over the intro for half a second before the app comes in
    lockup.opacity = 1 - seg(t, H + 640, H + 820);
    lockup.scale = 1 + 0.06 * easeOutCubic(seg(t, H + 120, H + 880));
    him.opacity = lockup.opacity;
    intro = 1 - seg(t, H + 660, H + 860);
    home.opacity = easeOutCubic(seg(t, H + 620, H + 860));
    home.translateY = 16 * (1 - easeOutCubic(seg(t, H + 620, H + 880)));
  }

  return {
    knot: knotFrame,
    splash: { opacity: 0 },
    ring,
    pal: him,
    sparkles,
    cards,
    star,
    letters,
    lockup,
    bar,
    intro: { opacity: intro },
    home,
    done: Number.isFinite(H) && t >= H + HAND_MS,
  };
}

/** The frame at `elapsedMs` since the app's first frame; `readyAt` in the same clock, null until the app is ready */
export function wizardIntroFrame(elapsedMs: number, readyAt: number | null, stage: WizardIntroStage, still = false): WizardIntroFrame {
  'worklet';
  const t = Number.isFinite(elapsedMs) ? Math.max(0, elapsedMs) : 0;
  if (still) return stillFrame(t, readyAt, stage);
  const lead = WIZARD_INTRO.lead;
  return movingFrame(t + lead, readyAt === null ? null : readyAt + lead, stage);
}
