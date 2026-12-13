/** Shared drawing data for the sign-in screen, used by both the web and the native app. */

/* ---------- The stage ---------- */

/**
 * The stage everything is laid out on: the design's phone, 390 by 867. On a screen of
 * another width everything scales with the width.
 */
export const LAUNCH_STAGE = { width: 390, height: 867 } as const;

/** The colours the tokens don't have, the same in both themes */
export const LAUNCH_INKS = {
  /** The words on the night canvas */
  cream: '#FDE9D2',
  /** The cards' glow and the knot's ring */
  glow: '#FE8207',
  /** The glow inside the cards, redder than their edges */
  ember: '#F2580E',
  /** The wizard's own ink and cream: the outline and rim of the cards and star drawn round him in the launch intro */
  palInk: '#16171D',
  palCream: '#FEEED4',
} as const;

/* ---------- The cards behind sign-in ---------- */

/** A direction in the card's own frame (degrees: 0 its right edge, -90 its top edge) and how a colour runs along it */
export interface LaunchLight {
  /** Toward the bright side */
  angle: number;
  /** Where along it (0 the far corner, 1 the near one) the colour starts */
  from: number;
  /** How it rises from there: below 0.5 most of the way early (along the edge), above 0.5 late (kept to the corner) */
  bend: number;
  /** Its strength at the near corner (1 is full colour; above it, full colour sooner) */
  strength: number;
}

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
  /** The orange: on the edge, glowing in from it, and warming the face */
  glow: LaunchLight;
  /** Toward where on the card (the same kind of angle) the warmth spreads from, if not along the glow */
  warm?: number;
  /** The grey of the edge where the orange isn't, and the lighter side of the face */
  sheen: LaunchLight;
  /** The card that holds the knot */
  emblem?: boolean;
}

const NONE: LaunchLight = { angle: -90, from: 0, bend: 0.5, strength: 0 };

const card = (c: Omit<LaunchCard, 'radius' | 'glow' | 'sheen'> & Partial<LaunchCard>): LaunchCard => ({
  radius: 16.5,
  glow: NONE,
  sheen: NONE,
  ...c,
});

/** Back to front. Measured from the design's login picture. */
export const LAUNCH_CARDS: readonly LaunchCard[] = [
  // Top right, behind: a grey edge fading down from the top of the screen
  card({
    x: 326.5,
    y: 54.5,
    width: 165.7,
    height: 231.4,
    angle: 21,
    anchor: 'top',
    sheen: { angle: -90, from: 0.2, bend: 0.3, strength: 0.85 },
  }),
  // Top left, behind the knot's card: orange at its top right corner
  card({
    x: 58.6,
    y: 134.3,
    width: 223.0,
    height: 159.6,
    angle: -19,
    anchor: 'top',
    glow: { angle: -40, from: 0.8, bend: 0.5, strength: 1.75 },
    sheen: { angle: 175, from: 0.7, bend: 0.3, strength: 0.4 },
  }),
  // Right, behind the knot's card: orange along its top edge
  card({
    x: 270.9,
    y: 208.1,
    width: 174.7,
    height: 125.0,
    angle: 19,
    anchor: 'top',
    glow: { angle: -80, from: 0.5, bend: 0.7, strength: 2 },
  }),
  // Right, lower: grey at its top left corner
  card({
    x: 412.6,
    y: 352.2,
    width: 151.4,
    height: 211.4,
    angle: -20,
    anchor: 'top',
    sheen: { angle: -120, from: 0.7, bend: 0.6, strength: 1 },
  }),
  // The knot's card: orange down its right side, grey at its top left
  card({
    x: 137,
    y: 196.8,
    width: 166.8,
    height: 233.0,
    angle: -16,
    anchor: 'top',
    glow: { angle: 0, from: 0.35, bend: 0.3, strength: 1.1 },
    warm: -50,
    sheen: { angle: -140, from: 0.1, bend: 0.7, strength: 1 },
    emblem: true,
  }),
  // Bottom left: orange at its top left corner
  card({
    x: 218.3,
    y: 834.9,
    width: 136.1,
    height: 190.1,
    angle: -18,
    anchor: 'bottom',
    glow: { angle: -120, from: 0.7, bend: 0.5, strength: 1.75 },
  }),
  // Bottom right, in front: orange at its top left corner
  card({
    x: 330.5,
    y: 819,
    width: 155.1,
    height: 216.6,
    angle: 17,
    anchor: 'bottom',
    glow: { angle: -160, from: 0.7, bend: 0.6, strength: 2 },
    sheen: { angle: -130, from: 0.2, bend: 0.7, strength: 0.8 },
  }),
];

/** The knot on its card, turned with it: an orange ring, and the knot picture (which carries its own margin) inside it. `x`, `y` are its centre in the card's frame. */
export const LAUNCH_EMBLEM = {
  ring: 97,
  ringWidth: 3.25,
  knot: 130,
  x: 0,
  y: -3.3,
} as const;

/** The edge's width */
export const LAUNCH_EDGE = 5.5;

/**
 * Bands drawn along the edge, each `depth` deep: the glow just inside it (orange, as
 * strong as the edge) and the shadow outside it (black). Layered bands draw the same
 * everywhere, where a blur filter would not.
 */
const bands = (depths: number[], opacity: number) => depths.map((depth) => ({ depth, opacity }));
export const LAUNCH_GLOW: readonly { depth: number; opacity: number }[] = bands([11, 9, 7.5, 6, 4.75, 3.75, 2.75], 0.065);
export const LAUNCH_SHADOW: readonly { depth: number; opacity: number }[] = bands([27, 21, 16, 12, 9, 6, 4, 2], 0.09);

/**
 * The warmth on a card's face: orange spreading from its lit corner, `reach` of the
 * card's longer side, strongest at the corner (scaled by the card's glow).
 */
export const LAUNCH_WARMTH = {
  reach: 0.6,
  stops: [
    { offset: 0, opacity: 0.26 },
    { offset: 0.4, opacity: 0.09 },
    { offset: 1, opacity: 0 },
  ],
} as const;

/** A gradient stop: where (0 to 1) and how strong */
export interface LaunchStop {
  offset: number;
  opacity: number;
}

/**
 * The stops of a light: nothing up to `from`, then rising to its strength. A strength
 * above 1 reaches full colour before the near corner and holds it there.
 */
function stops(light: LaunchLight): LaunchStop[] {
  if (light.strength === 0) return [{ offset: 0, opacity: 0 }];
  const { from, bend, strength } = light;
  const points: LaunchStop[] = [
    { offset: from, opacity: 0 },
    { offset: from + (1 - from) * bend, opacity: strength * (1 - bend) },
    { offset: 1, opacity: strength },
  ];
  const out: LaunchStop[] = [points[0]];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (a.opacity < 1 && b.opacity > 1)
      out.push({ offset: a.offset + ((b.offset - a.offset) * (1 - a.opacity)) / (b.opacity - a.opacity), opacity: 1 });
    out.push(b);
  }
  return out.map((stop) => ({ offset: round(stop.offset), opacity: round(Math.min(1, stop.opacity)) }));
}

/** A gradient's ends in the card's own frame (its centre at 0, 0) */
export interface LaunchRun {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface PlacedLaunchCard extends LaunchCard {
  /** Index in LAUNCH_CARDS, for ids */
  key: number;
  /** Screen position of the centre and the screen size of everything else */
  cx: number;
  cy: number;
  w: number;
  h: number;
  r: number;
  /** Where the glow's and the sheen's gradients run, in screen units in the card's frame, and their stops */
  glowRun: LaunchRun;
  /** The orange of the edge and the glow just inside it */
  edgeStops: LaunchStop[];
  sheenRun: LaunchRun;
  sheenStops: LaunchStop[];
  /** Where the warmth spreads from and how far, in the card's frame */
  warmth: { cx: number; cy: number; r: number };
}

export interface LaunchScene {
  /** Screen px per stage point */
  scale: number;
  cards: PlacedLaunchCard[];
  /** The knot's card, placed */
  emblem: PlacedLaunchCard;
}

/** A gradient across a w by h box toward `angle`, from its far corner to its near one */
function run(w: number, h: number, angle: number): LaunchRun {
  const a = (angle * Math.PI) / 180;
  const ux = Math.cos(a);
  const uy = Math.sin(a);
  const reach = (Math.abs(ux) * w + Math.abs(uy) * h) / 2;
  return {
    x1: round(-ux * reach),
    y1: round(-uy * reach),
    x2: round(ux * reach),
    y2: round(uy * reach),
  };
}

/** The point on a w by h box's edge toward `angle`, a little inside it */
function rim(w: number, h: number, angle: number): { cx: number; cy: number } {
  const a = (angle * Math.PI) / 180;
  const ux = Math.cos(a);
  const uy = Math.sin(a);
  const t = Math.min(w / 2 / Math.max(Math.abs(ux), 1e-6), h / 2 / Math.max(Math.abs(uy), 1e-6)) * 0.92;
  return { cx: round(ux * t), cy: round(uy * t) };
}

/** How far a card reaches below its centre once turned */
function reachBelow(c: LaunchCard): number {
  const a = (c.angle * Math.PI) / 180;
  return (Math.abs(c.width * Math.sin(a)) + Math.abs(c.height * Math.cos(a))) / 2;
}

/** The cards on a screen of this size, the top ones moved by `lift` (negative is up) */
export function launchScene(width: number, height: number, lift = 0): LaunchScene {
  const scale = width / LAUNCH_STAGE.width;
  const cards = LAUNCH_CARDS.map((c, key): PlacedLaunchCard => {
    const w = c.width * scale;
    const h = c.height * scale;
    const glowRun = run(w, h, c.glow.angle);
    return {
      ...c,
      key,
      cx: c.x * scale,
      cy: c.anchor === 'top' ? c.y * scale + lift : height - (LAUNCH_STAGE.height - c.y) * scale,
      w,
      h,
      r: c.radius * scale,
      glowRun,
      edgeStops: stops(c.glow),
      sheenRun: run(w, h, c.sheen.angle),
      sheenStops: stops(c.sheen),
      warmth: {
        ...rim(w, h, c.warm ?? c.glow.angle),
        r: round(Math.max(w, h) * LAUNCH_WARMTH.reach),
      },
    };
  });
  return {
    scale,
    cards,
    emblem: cards.find((c) => c.emblem) ?? cards[cards.length - 1],
  };
}

/* ---------- The wordmark ---------- */

/**
 * "PodPal" in the display face with the wizard for its "o". Sizes are in em of the
 * words: the wizard picture's box, how far it is pulled into the letters each side, and
 * how far its cards drop below the baseline. Measured from the design: the hat rises
 * a quarter of the capital height above the letters and the cards dip a sixth below.
 */
export const LAUNCH_WORDMARK = {
  fontSize: 78,
  lineHeight: 1.05,
  /** How far the words' line reaches below their baseline (em): half the line less the display face's centre above the baseline */
  descent: 0.2705,
  letterSpacing: -0.01,
  wizard: { width: 1.0125, height: 1.06, before: -0.027, after: -0.06, drop: 0.123 },
  /** The words' baseline on the stage */
  baseline: 463,
  tagline: 'Every pod needs a pal.',
  /** The tagline: its size and letter spacing (em), its distance from the words above, and its space below */
  taglineType: { fontSize: 13.5, lineHeight: 16, tracking: 0.18 },
  taglineTop: -6.5,
  taglineBottom: 42,
  /** The orange rules either side of the tagline */
  rule: { width: 34, height: 2.5, gap: 18 },
} as const;

/** The wordmark's size on a screen this wide: its full size from 390 up, in step with the width below */
export function launchWordmarkSize(width: number): number {
  return Math.round(Math.min(LAUNCH_WORDMARK.fontSize, (width * LAUNCH_WORDMARK.fontSize) / LAUNCH_STAGE.width));
}

/** Stage points kept clear between the knot's card and the wordmark when the screen is short */
export const LAUNCH_CLEARANCE = 20;

export interface LaunchLayout {
  scene: LaunchScene;
  /** Where the words and buttons start: the top of the wordmark (the wizard picture's top) */
  footTop: number;
}

/**
 * The sign-in screen on a screen of this size, with words and buttons `footHeight`
 * tall. The top cards keep to the top and the bottom cards to the bottom. The words sit
 * where the design has them, moved by half of what the screen is taller or shorter; the
 * buttons follow them down, in front of the bottom cards if need be. Only when the whole
 * column can't fit under the knot's card do the top cards move up.
 */
export function launchLayout(width: number, height: number, footHeight = 0): LaunchLayout {
  const scale = width / LAUNCH_STAGE.width;
  const em = launchWordmarkSize(width);
  const above = (LAUNCH_WORDMARK.wizard.height - LAUNCH_WORDMARK.wizard.drop) * em;
  const ideal = LAUNCH_WORDMARK.baseline * scale + (height - LAUNCH_STAGE.height * scale) / 2 - above;
  const emblem = LAUNCH_CARDS.find((c) => c.emblem) ?? LAUNCH_CARDS[LAUNCH_CARDS.length - 1];
  const clear = (emblem.y + reachBelow(emblem) + LAUNCH_CLEARANCE) * scale;
  const lowest = height - footHeight;
  const top = Math.min(lowest, Math.max(clear, ideal));
  return {
    // The cards move by the unrounded overlap: rounding the words' place must not nudge them
    scene: launchScene(width, height, Math.min(0, top - clear)),
    footTop: Math.round(top),
  };
}

const round = (n: number) => Math.round(n * 1000) / 1000;
