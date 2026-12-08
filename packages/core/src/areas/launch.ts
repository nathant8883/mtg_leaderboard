/** Shared drawing data for the sign-in screen, used by both the web and the native app. */

/* ---------- The cards behind sign-in ---------- */

/**
 * The stage the cards are laid out on: a phone 390 wide. On a screen of another
 * width everything scales with the width.
 */
export const LAUNCH_STAGE = { width: 390, height: 867 } as const;

export interface LaunchCard {
  /** Centre on the stage. A card anchored to the bottom keeps its distance from the stage's bottom edge. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Degrees, clockwise */
  angle: number;
  /** Corner radius */
  radius: number;
  anchor: 'top' | 'bottom';
  /** Degrees, in the card's own frame (0 its right edge, -90 its top edge): where its edge glows orange */
  lit: number;
  /** How much of the edge, from the dark side, stays grey before it turns orange (0 to 1) */
  grey: number;
  /** The whole card's opacity */
  opacity: number;
  /** The card that holds the knot */
  emblem?: boolean;
}

const defineCard = (c: Omit<LaunchCard, 'radius' | 'grey' | 'opacity'> & Partial<LaunchCard>): LaunchCard => ({
  radius: 18,
  grey: 0.45,
  opacity: 1,
  ...c,
});

/** Back to front. From the design's login picture. */
export const LAUNCH_CARDS: readonly LaunchCard[] = [
  defineCard({ x: 331, y: 29, width: 181, height: 213, angle: 20, anchor: 'top', lit: -90, opacity: 0.4 }),
  defineCard({ x: 69, y: 146, width: 181, height: 213, angle: -16, anchor: 'top', lit: -40 }),
  defineCard({ x: 433, y: 346, width: 181, height: 213, angle: -22, anchor: 'top', lit: 0, grey: 0.8 }),
  defineCard({ x: 265, y: 232, width: 148, height: 175, angle: 20, anchor: 'top', lit: -40 }),
  defineCard({ x: 136, y: 194, width: 190, height: 222, angle: -14, anchor: 'top', lit: -50, emblem: true }),
  defineCard({ x: 246, y: 836, width: 181, height: 213, angle: -15, anchor: 'bottom', lit: -130 }),
  defineCard({ x: 350, y: 824, width: 181, height: 213, angle: 14, anchor: 'bottom', lit: -150 }),
];

/** The knot on its card: an orange ring, and the knot picture (which carries its own margin) inside it */
export const LAUNCH_EMBLEM = { ring: 98, ringWidth: 3, knot: 130 } as const;

/**
 * The glow: the card's edge drawn again, wider and fainter each time, under the
 * crisp edge. Layered strokes draw the same everywhere, where a blur filter would not.
 */
export const LAUNCH_GLOW: readonly { width: number; opacity: number }[] = [
  { width: 28, opacity: 0.05 },
  { width: 19, opacity: 0.08 },
  { width: 12, opacity: 0.12 },
  { width: 7, opacity: 0.2 },
  { width: 4, opacity: 0.36 },
];

/** The crisp edge */
export const LAUNCH_EDGE = 2;

export interface PlacedLaunchCard extends LaunchCard {
  /** Index in LAUNCH_CARDS, for ids */
  key: number;
  /** Screen position of the centre and the screen size of everything else */
  cx: number;
  cy: number;
  w: number;
  h: number;
  r: number;
  /** The gradient across the card toward its lit side, in its own box (0 to 1) */
  from: { x: number; y: number };
  to: { x: number; y: number };
}

export interface LaunchScene {
  /** Screen px per stage point */
  scale: number;
  cards: PlacedLaunchCard[];
  /** The knot's card, placed */
  emblem: PlacedLaunchCard;
}

/** Stage points kept clear between the knot's card and the words under it */
export const LAUNCH_CLEARANCE = 28;

/** Stage points kept under the words for the bottom cards, on a screen tall enough to spare them */
export const LAUNCH_FOOT_LIFT = 130;

/** How far a card reaches below its centre once turned */
function reachBelow(c: LaunchCard): number {
  const a = (c.angle * Math.PI) / 180;
  return (Math.abs(c.width * Math.sin(a)) + Math.abs(c.height * Math.cos(a))) / 2;
}

/**
 * The cards on a screen of this size. Top cards move by half of what the screen is
 * taller or shorter than the stage, and further up when the words (whose top is
 * `wordsTop`) would otherwise reach the knot's card. Bottom cards keep to the
 * bottom edge, lower by what launchFootLift can't give them.
 */
export function launchScene(width: number, height: number, wordsTop = height): LaunchScene {
  const scale = width / LAUNCH_STAGE.width;
  const emblemCard = LAUNCH_CARDS.find((c) => c.emblem) ?? LAUNCH_CARDS[LAUNCH_CARDS.length - 1];
  const emblemBottom = emblemCard.y + reachBelow(emblemCard) + LAUNCH_CLEARANCE;
  const shift = Math.min((height - LAUNCH_STAGE.height * scale) / 2, wordsTop - emblemBottom * scale);
  // Where the words can't spare the bottom cards their room, the cards drop down out of the way
  const drop = LAUNCH_FOOT_LIFT * scale - launchFootLift(width, height);
  const cards = LAUNCH_CARDS.map((c, key): PlacedLaunchCard => {
    const rad = (c.lit * Math.PI) / 180;
    const dx = Math.cos(rad) / 2;
    const dy = Math.sin(rad) / 2;
    return {
      ...c,
      key,
      cx: c.x * scale,
      cy: c.anchor === 'top' ? c.y * scale + shift : height - (LAUNCH_STAGE.height - c.y) * scale + drop,
      w: c.width * scale,
      h: c.height * scale,
      r: c.radius * scale,
      from: { x: round(0.5 - dx), y: round(0.5 - dy) },
      to: { x: round(0.5 + dx), y: round(0.5 + dy) },
    };
  });
  return { scale, cards, emblem: cards[LAUNCH_CARDS.indexOf(emblemCard)] };
}

/** The room under the words for the bottom cards: none on a short screen */
export function launchFootLift(width: number, height: number): number {
  return Math.round(Math.max(0, Math.min((LAUNCH_FOOT_LIFT * width) / LAUNCH_STAGE.width, height - 700)));
}

const round = (n: number) => Math.round(n * 1000) / 1000;

/* ---------- The wordmark ---------- */

/**
 * "PodPal" with the wizard for its "o": the words in the display face, the wizard
 * `mascot` em wide, pulled into the letters on each side and dropped below the
 * baseline by `drop` em.
 */
export const LAUNCH_WORDMARK = {
  fontSize: 78,
  mascot: 1.3,
  before: -0.2,
  after: -0.24,
  drop: 0.12,
  tagline: 'Every pod needs a pal.',
  /** The orange rules either side of the tagline */
  rule: { width: 34, height: 2, gap: 16 },
} as const;

/** The wordmark's size on a screen this wide: its full size from 390 up, in step with the width below */
export function launchWordmarkSize(width: number): number {
  return Math.round(Math.min(LAUNCH_WORDMARK.fontSize, (width * LAUNCH_WORDMARK.fontSize) / LAUNCH_STAGE.width));
}

/* ---------- The wizard ---------- */

/** The wizard's colours by part; the apps fill the ones that are tokens (band, cards, sparkles) */
export type MascotInk = 'rim' | 'line' | 'hat' | 'hatShade' | 'brim' | 'band' | 'face' | 'blush' | 'cardU' | 'cardR' | 'cardG' | 'spark';

/** The colours the tokens don't have */
export const LAUNCH_INKS = {
  cream: '#FDE9D2',
  line: '#17130F',
  hat: '#5B4B94',
  hatShade: '#433571',
  brim: '#4A3C7D',
} as const;

export interface MascotPart {
  d: string;
  fill?: MascotInk;
  stroke?: MascotInk;
  /** Stroke width in viewBox units */
  width?: number;
  opacity?: number;
}

const OUTLINE = 2;
const RIM = 6;

/** A 4-pointed sparkle at (x, y) reaching r */
function sparkle(x: number, y: number, r: number): string {
  const k = r * 0.16;
  return `M${x} ${y - r}Q${x + k} ${y - k} ${x + r} ${y}Q${x + k} ${y + k} ${x} ${y + r}Q${x - k} ${y + k} ${x - r} ${y}Q${x - k} ${y - k} ${x} ${y - r}Z`;
}

/** A rounded rectangle turned `angle` degrees about (px, py), as a path */
function cardPath(x: number, y: number, w: number, h: number, r: number, angle: number, px: number, py: number): string {
  const a = (angle * Math.PI) / 180;
  const p = (u: number, v: number) => {
    const dx = u - px;
    const dy = v - py;
    return `${round(px + dx * Math.cos(a) - dy * Math.sin(a))} ${round(py + dx * Math.sin(a) + dy * Math.cos(a))}`;
  };
  return (
    `M${p(x + r, y)}L${p(x + w - r, y)}Q${p(x + w, y)} ${p(x + w, y + r)}` +
    `L${p(x + w, y + h - r)}Q${p(x + w, y + h)} ${p(x + w - r, y + h)}` +
    `L${p(x + r, y + h)}Q${p(x, y + h)} ${p(x, y + h - r)}` +
    `L${p(x, y + r)}Q${p(x, y)} ${p(x + r, y)}Z`
  );
}

/** A circle as a path */
function circle(x: number, y: number, r: number): string {
  return `M${x - r} ${y}A${r} ${r} 0 1 0 ${x + r} ${y}A${r} ${r} 0 1 0 ${x - r} ${y}Z`;
}

/** A tilted ellipse as a path */
function ellipse(x: number, y: number, rx: number, ry: number, angle: number): string {
  const a = (angle * Math.PI) / 180;
  const ax = round(rx * Math.cos(a));
  const ay = round(rx * Math.sin(a));
  return `M${round(x - ax)} ${round(y - ay)}A${rx} ${ry} ${angle} 1 0 ${round(x + ax)} ${round(y + ay)}A${rx} ${ry} ${angle} 1 0 ${round(x - ax)} ${round(y - ay)}Z`;
}

const HAT_CONE = 'M30 47C30.5 40 31.5 34 33.5 28.5L19 30C23.5 20 32.5 11 44 11C56.5 11 66.5 23.5 72 39Z';
const HAT_BRIM = ellipse(50, 46, 44, 10, -12);
const FACE = circle(50, 66, 21);
const HAND_L = ellipse(37.5, 93, 6, 5.2, -15);
const THUMB_L = ellipse(41.5, 89.3, 2.4, 3.4, 30);
const HAND_R = ellipse(62.5, 93, 6, 5.2, 15);
const THUMB_R = ellipse(58.5, 89.3, 2.4, 3.4, -30);
const FAN = { x: 42.5, y: 74, w: 15, h: 21, r: 2.4, px: 50, py: 98 };

/** The wizard on a 100 by 100 grid, back to front: hat, face, cards, hands, sparkles */
export const MASCOT = {
  size: 100,
  parts: [
    // The cream edge round the whole figure, so the hat reads on the dark
    { d: HAT_BRIM, stroke: 'rim', width: RIM },
    { d: HAT_CONE, stroke: 'rim', width: RIM },
    { d: FACE, stroke: 'rim', width: RIM },
    // Face
    { d: FACE, fill: 'face', stroke: 'line', width: OUTLINE },
    { d: ellipse(36.5, 68.5, 3, 1.8, 0), fill: 'blush', opacity: 0.45 },
    { d: ellipse(63.5, 68.5, 3, 1.8, 0), fill: 'blush', opacity: 0.45 },
    { d: 'M38.5 64Q42 59 45.5 64', stroke: 'line', width: 2.4 },
    { d: 'M54.5 64Q58 59 61.5 64', stroke: 'line', width: 2.4 },
    { d: 'M46 68.5Q50 73.5 54 68.5Z', fill: 'line', stroke: 'line', width: 1.2 },
    // Hat: brim, cone, its shaded side, band
    { d: HAT_BRIM, fill: 'brim', stroke: 'line', width: OUTLINE },
    { d: ellipse(50, 44.6, 34, 5.6, -12), fill: 'hatShade' },
    { d: HAT_CONE, fill: 'hat', stroke: 'line', width: OUTLINE },
    { d: 'M47 11.5C57.5 13 66.5 24.5 72 39L64.5 41C61.5 29 55.5 17.5 47 11.5Z', fill: 'hatShade' },
    { d: 'M30.2 41.3Q50 35.5 69.4 31.6L71.9 38.8Q50 42.6 29.6 48.6Z', fill: 'band', stroke: 'line', width: 1.6 },
    // The fan of cards
    { d: cardPath(FAN.x - 7, FAN.y + 1, FAN.w, FAN.h, FAN.r, -24, FAN.px - 7, FAN.py), fill: 'cardU', stroke: 'line', width: 1.6 },
    { d: cardPath(FAN.x + 7, FAN.y + 1, FAN.w, FAN.h, FAN.r, 24, FAN.px + 7, FAN.py), fill: 'cardG', stroke: 'line', width: 1.6 },
    { d: cardPath(FAN.x, FAN.y - 1, FAN.w, FAN.h, FAN.r, 0, FAN.px, FAN.py), fill: 'cardR', stroke: 'line', width: 1.6 },
    // Hands
    { d: HAND_L, fill: 'face', stroke: 'line', width: 1.6 },
    { d: HAND_R, fill: 'face', stroke: 'line', width: 1.6 },
    { d: THUMB_L, fill: 'face', stroke: 'line', width: 1.4 },
    { d: THUMB_R, fill: 'face', stroke: 'line', width: 1.4 },
    // Sparkles by the hat's tip
    { d: sparkle(84, 12, 8.5), fill: 'spark' },
    { d: sparkle(94.5, 25, 5), fill: 'spark' },
  ] satisfies MascotPart[] as readonly MascotPart[],
} as const;
