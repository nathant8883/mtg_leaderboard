/**
 * The event's moments, as the design draws them (design v2, fx/tv.js): every player is a card.
 *
 * - The deal: the event's name, then the players' cards shuffled, dealt into pods face down and
 *   turned over, pod by pod. On the TV as the event starts, and on the organiser's phone.
 * - Between rounds: the standings move, the biggest climber is marked, and the next round is dealt.
 * - The champion: third, second and first turned over, and the winner takes the screen.
 *
 * Every frame is a pure function of t, the milliseconds since the scene began, so web and native
 * draw the same picture at the same moment. Feed it t, draw what comes back. With reduced motion
 * nothing flies: things fade in where they end up.
 */
import { clamp01, easeOutCubic } from './easing';

// ─── Easing ─────────────────────────────────────────────────────

/** Slow, fast, slow. Input outside 0-1 is clamped. */
export function easeInOutCubic(x: number): number {
  const k = clamp01(x);
  return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
}

/** How far t is through the span from a to b, 0-1 */
const seg = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const out3 = easeOutCubic;
const inOut = easeInOutCubic;

// ─── The stage ──────────────────────────────────────────────────

/** A player's card, unscaled */
export const SCENE_CARD_WIDTH = 116;
export const SCENE_CARD_HEIGHT = 162;
/** A TV scene is drawn on this stage and scaled to fit the screen */
export const TV_STAGE_WIDTH = 1280;
export const TV_STAGE_HEIGHT = 720;

/** The room's TV, or a phone in the hand */
export type SceneKind = 'tv' | 'phone';

export interface SceneStage {
  kind: SceneKind;
  width: number;
  height: number;
  /** Kept clear at the top and bottom (a phone's status bar and home indicator) */
  insetTop: number;
  insetBottom: number;
}

/** The stage a scene is drawn on. A TV is always 1280 by 720; a phone is its own screen. */
export function sceneStage(kind: SceneKind, width = 0, height = 0, insetTop = 0, insetBottom = 0): SceneStage {
  if (kind === 'tv') return { kind, width: TV_STAGE_WIDTH, height: TV_STAGE_HEIGHT, insetTop: 0, insetBottom: 0 };
  return { kind, width: Math.max(1, width), height: Math.max(1, height), insetTop, insetBottom };
}

/** How much a TV stage is scaled to fit a screen of this size */
export function tvStageFit(width: number, height: number): number {
  return Math.max(0, Math.min(width / TV_STAGE_WIDTH, height / TV_STAGE_HEIGHT));
}

/** A phone short enough that the header and the button tighten up (a phone on its side) */
const compact = (stage: SceneStage) => stage.kind === 'phone' && stage.height < 600;

/** A font size that keeps a line of this many characters inside maxWidth */
function fitSize(base: number, maxWidth: number, length: number): number {
  const fits = maxWidth / (Math.max(1, length) * 0.53);
  return Math.round(Math.max(8, Math.min(base, fits)) * 2) / 2;
}

export interface ScenePoint {
  x: number;
  y: number;
}

export interface SceneBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

// ─── The header: the event's name and its rounds ────────────────

export interface SceneHeadLayout {
  /** The name big in the middle as the event starts: x is its centre */
  big: { x: number; y: number; size: number; maxWidth: number };
  /** The name in the corner: x is its left edge */
  small: { x: number; y: number; size: number; maxWidth: number };
  /** The line under the big name */
  subSize: number;
  subGap: number;
  /** How far below the big name its rule sits */
  ruleGap: number;
}

export interface SceneDotsLayout {
  /** From the stage's right edge */
  right: number;
  top: number;
  dot: number;
  gap: number;
  labelSize: number;
}

/** Room for the round dots and the longest label beside them ("Round 10 complete") */
function dotsWidth(dots: SceneDotsLayout, rounds: number): number {
  const count = Math.max(1, rounds);
  return count * dots.dot + (count - 1) * dots.gap + 8 + dots.labelSize * 7.5;
}

export function sceneDots(stage: SceneStage): SceneDotsLayout {
  if (stage.kind === 'tv') return { right: 64, top: 52, dot: 10, gap: 9, labelSize: 18 };
  const head = phoneHeadTop(stage);
  return compact(stage)
    ? { right: 20, top: head + 6, dot: 8, gap: 7, labelSize: 14 }
    : { right: 20, top: head + 12, dot: 10, gap: 9, labelSize: 15 };
}

function phoneHeadTop(stage: SceneStage): number {
  if (compact(stage)) return stage.insetTop + 14;
  return Math.max(stage.insetTop + 16, Math.round((stage.height * 104) / 844));
}

/** Where the event's name stands, big and then in the corner. `name` is the event's name. */
export function sceneHead(stage: SceneStage, name: string, rounds: number): SceneHeadLayout {
  const { width: W, height: H } = stage;
  const dots = sceneDots(stage);
  if (stage.kind === 'tv') {
    const cornerRoom = W - 64 - 64 - dotsWidth(dots, rounds) - 32;
    return {
      big: { x: W / 2, y: 250, size: fitSize(104, W - 128, name.length), maxWidth: W - 128 },
      small: { x: 64, y: 44, size: fitSize(40, cornerRoom, name.length), maxWidth: cornerRoom },
      subSize: 22,
      subGap: 18,
      ruleGap: 34,
    };
  }
  const top = phoneHeadTop(stage);
  const cornerRoom = W - 20 - 20 - dotsWidth(dots, rounds) - 16;
  const tight = compact(stage);
  return {
    big: { x: W / 2, y: Math.round(H * (tight ? 0.3 : 300 / 844)), size: fitSize(40, W - 40, name.length), maxWidth: W - 40 },
    small: { x: 20, y: top, size: fitSize(tight ? 22 : 30, cornerRoom, name.length), maxWidth: cornerRoom },
    subSize: 16,
    subGap: 12,
    ruleGap: 22,
  };
}

// ─── The pods: panels on the table, a seat for each card ────────

interface PodMetrics {
  /** Inside a panel, in card units (they scale with the cards) */
  padX: number;
  padY: number;
  gap: number;
  /** Around the panels, in px */
  labelHeight: number;
  gapX: number;
  gapY: number;
  maxScale: number;
}

const POD_METRICS: Record<SceneKind, PodMetrics> = {
  tv: { padX: 18, padY: 44, gap: 4, labelHeight: 30, gapX: 72, gapY: 24, maxScale: 1 },
  phone: { padX: 23, padY: 26, gap: 24, labelHeight: 24, gapX: 16, gapY: 26, maxScale: 0.6 },
};

export interface ScenePodLayout {
  /** The panel */
  box: SceneBox;
  /** The top left of the pod's name */
  label: ScenePoint;
  /** The centre of each seat's card */
  seats: ScenePoint[];
}

export interface SceneDealLayout {
  stage: SceneStage;
  head: SceneHeadLayout;
  dots: SceneDotsLayout;
  /** How big a dealt card is: 1 is 116 by 162 */
  cardScale: number;
  pods: ScenePodLayout[];
  /** The centre of the stack the cards are dealt from */
  stack: ScenePoint;
  /** The organiser's button, on a phone */
  go: SceneBox | null;
  /** The pods' names */
  labelSize: number;
}

/** The phone's button: Start round 1, the kit's button */
function phoneGo(stage: SceneStage): SceneBox {
  const tight = compact(stage);
  const h = 52;
  return { x: 20, y: stage.height - stage.insetBottom - (tight ? 12 : 44) - h, w: stage.width - 40, h };
}

/**
 * Where the pods go and how big the cards are, for pods of these sizes. The panels are laid in
 * the grid that gives the biggest cards; on a TV the grid is centred, on a phone it hangs under
 * the header. Every panel is as wide as the biggest pod, and a smaller pod's seats are centred.
 */
export function sceneDealLayout(stage: SceneStage, podSizes: readonly number[], name: string, rounds: number): SceneDealLayout {
  const { width: W, height: H } = stage;
  const metrics = POD_METRICS[stage.kind];
  const head = sceneHead(stage, name, rounds);
  const dots = sceneDots(stage);
  const go = stage.kind === 'phone' ? phoneGo(stage) : null;

  const area: SceneBox =
    stage.kind === 'tv'
      ? { x: 64, y: 120, w: W - 128, h: 564 }
      : (() => {
          const top = head.small.y + (compact(stage) ? head.small.size + 20 : 98);
          return { x: 20, y: top, w: W - 40, h: Math.max(40, (go as SceneBox).y - 16 - top) };
        })();

  const count = Math.max(1, podSizes.length);
  const most = Math.max(1, ...podSizes);
  const unitW = 2 * metrics.padX + most * SCENE_CARD_WIDTH + (most - 1) * metrics.gap;
  const unitH = 2 * metrics.padY + SCENE_CARD_HEIGHT;

  let columns = 1;
  let scale = 0;
  for (let c = 1; c <= count; c += 1) {
    const r = Math.ceil(count / c);
    const across = (area.w - (c - 1) * metrics.gapX) / (c * unitW);
    const down = (area.h - r * metrics.labelHeight - (r - 1) * metrics.gapY) / (r * unitH);
    const s = Math.min(across, down, metrics.maxScale);
    if (s > scale + 1e-6) {
      scale = s;
      columns = c;
    }
  }
  scale = Math.max(0.05, scale);
  const rows = Math.ceil(count / columns);
  const panelW = unitW * scale;
  const panelH = unitH * scale;
  const gridH = rows * (metrics.labelHeight + panelH) + (rows - 1) * metrics.gapY;
  const top = stage.kind === 'tv' ? area.y + (area.h - gridH) / 2 : area.y;

  const pods = podSizes.map((size, index): ScenePodLayout => {
    const row = Math.floor(index / columns);
    const inRow = Math.min(columns, count - row * columns);
    const rowW = inRow * panelW + (inRow - 1) * metrics.gapX;
    const x = area.x + (area.w - rowW) / 2 + (index % columns) * (panelW + metrics.gapX);
    const y = top + row * (metrics.labelHeight + panelH + metrics.gapY) + metrics.labelHeight;
    const step = (SCENE_CARD_WIDTH + metrics.gap) * scale;
    const seatsW = size * SCENE_CARD_WIDTH * scale + (size - 1) * metrics.gap * scale;
    const first = x + (panelW - seatsW) / 2 + (SCENE_CARD_WIDTH * scale) / 2;
    return {
      box: { x, y, w: panelW, h: panelH },
      label: { x: x + (stage.kind === 'tv' ? 22 : 4), y: y - metrics.labelHeight },
      seats: Array.from({ length: size }, (_, seat) => ({ x: first + seat * step, y: y + panelH / 2 })),
    };
  });

  const stack: ScenePoint =
    stage.kind === 'tv' ? { x: W / 2, y: H / 2 + 30 } : { x: W / 2, y: (go as SceneBox).y - 16 - (SCENE_CARD_HEIGHT * scale) / 2 };

  return { stage, head, dots, cardScale: scale, pods, stack, go, labelSize: stage.kind === 'tv' ? 16 : 14 };
}

// ─── The standings between rounds ──────────────────────────────

export interface SceneBoardLayout {
  /** "Standings": its top left */
  title: ScenePoint & { size: number };
  /** The rows are drawn this wide and 44 high, then scaled by `scale` from their top left */
  rowWidth: number;
  rowHeight: number;
  scale: number;
  /** The top left of the row at each place, 0 first */
  slots: ScenePoint[];
}

const ROW_HEIGHT = 44;
const ROW_PITCH = 50;

/** The standings for this many players: one column if they fit, more if the rows would get too small. */
export function sceneBoardLayout(stage: SceneStage, rows: number): SceneBoardLayout {
  const { width: W, height: H } = stage;
  const n = Math.max(1, rows);
  const tv = stage.kind === 'tv';
  const titleTop = tv ? 132 : compact(stage) ? phoneHeadTop(stage) + 40 : phoneHeadTop(stage) + 70;
  const bottom = tv ? H - 40 : H - stage.insetBottom - 16;
  const areaX = tv ? 64 : 20;
  const areaW = W - 2 * areaX;
  const widest = tv ? 560 : Math.min(560, areaW);
  const narrowest = tv ? 300 : 280;
  const gap = tv ? 32 : 16;

  let columns = 1;
  let scale = 0;
  for (let c = 1; c <= 4; c += 1) {
    const perColumn = Math.ceil(n / c);
    // The title and the rows under it, all at scale s
    const down = (bottom - titleTop) / (54 + perColumn * ROW_PITCH - (ROW_PITCH - ROW_HEIGHT));
    const across = (areaW - (c - 1) * gap) / (c * narrowest);
    const s = Math.min(1, down, across);
    if (s > scale + 1e-6) {
      scale = s;
      columns = c;
    }
  }
  scale = Math.max(0.2, scale);
  const rowWidth = Math.min(widest, (areaW - (columns - 1) * gap) / (columns * scale));
  const boardW = columns * rowWidth * scale + (columns - 1) * gap;
  const x0 = (W - boardW) / 2;
  const rowsTop = titleTop + 54 * scale;
  const perColumn = Math.ceil(n / columns);
  const slots = Array.from({ length: n }, (_, place) => ({
    x: x0 + Math.floor(place / perColumn) * (rowWidth * scale + gap),
    y: rowsTop + (place % perColumn) * ROW_PITCH * scale,
  }));
  return { title: { x: x0, y: titleTop, size: (tv ? 30 : 24) * scale }, rowWidth, rowHeight: ROW_HEIGHT, scale, slots };
}

// ─── The champion ───────────────────────────────────────────────

export interface SceneChampLayout {
  /** The centres of the podium's cards: second on the left, first in the middle, third on the right */
  podium: [ScenePoint, ScenePoint, ScenePoint];
  podiumScale: number;
  /** Where the places' words hang under the cards: their top, and how wide */
  placeGap: number;
  placeSize: number;
  /** The winner's card at the end: its centre and scale */
  winner: ScenePoint & { scale: number };
  /** The champion's words: beside the card on a wide screen, under it on a tall one */
  text: ScenePoint & { align: 'left' | 'center'; label: number; who: number; line: number; stats: number; maxWidth: number };
}

/** The champion's scene. The TV's places, and on a phone the same picture fitted, or stacked when it is tall. */
export function sceneChampLayout(stage: SceneStage, championName: string): SceneChampLayout {
  const { width: W, height: H } = stage;
  const tall = stage.kind === 'phone' && H > W * 1.2;
  if (!tall) {
    // The TV's numbers, scaled to the stage (exactly 1 on a TV)
    const u = Math.min(W / TV_STAGE_WIDTH, H / TV_STAGE_HEIGHT);
    const ox = (W - TV_STAGE_WIDTH * u) / 2;
    const oy = (H - TV_STAGE_HEIGHT * u) / 2;
    const at = (x: number, y: number): ScenePoint => ({ x: ox + x * u, y: oy + y * u });
    const cx = TV_STAGE_WIDTH / 2;
    const cy = (top: number) => top + SCENE_CARD_HEIGHT / 2;
    const maxWidth = (TV_STAGE_WIDTH - 560 - 48) * u;
    return {
      podium: [at(cx - 200, cy(300)), at(cx, cy(262)), at(cx + 200, cy(300))],
      podiumScale: u,
      placeGap: 18 * u,
      placeSize: 18 * u,
      winner: { ...at(228 + SCENE_CARD_WIDTH / 2, cy(214)), scale: 1.86 * u },
      text: {
        ...at(560, 214),
        align: 'left',
        label: 18 * u,
        who: fitSize(124 * u, maxWidth, championName.length),
        line: 20 * u,
        stats: 18 * u,
        maxWidth,
      },
    };
  }
  const u = W / 390;
  const top = phoneHeadTop(stage) + 64;
  const winnerScale = 1.5 * u;
  const winnerH = SCENE_CARD_HEIGHT * winnerScale;
  const podiumScale = 0.8 * u;
  const podiumY = H * 0.42;
  return {
    podium: [
      { x: W / 2 - 120 * u, y: podiumY + 20 * u },
      { x: W / 2, y: podiumY },
      { x: W / 2 + 120 * u, y: podiumY + 20 * u },
    ],
    podiumScale,
    placeGap: 14 * u,
    placeSize: 16 * u,
    winner: { x: W / 2, y: top + winnerH / 2, scale: winnerScale },
    text: {
      x: W / 2,
      y: top + winnerH + 28 * u,
      align: 'center',
      label: 15 * u,
      who: fitSize(56 * u, W - 40, championName.length),
      line: 16 * u,
      stats: 15 * u,
      maxWidth: W - 40,
    },
  };
}

// ─── What every frame says ──────────────────────────────────────

/** A card: its centre, turn (degrees), size (1 is 116 by 162), how far it is turned over (180 face down, 0 face up) */
export interface SceneCardFrame {
  x: number;
  y: number;
  rotate: number;
  scale: number;
  flip: number;
  z: number;
  opacity: number;
}

/** Something that fades in and rises (or drops) into place: y is its offset from where it rests */
export interface SceneFade {
  opacity: number;
  y: number;
}

export interface SceneHeadFrame {
  /** Where the name stands: with `shift` -0.5 x is its centre, with 0 its left edge */
  x: number;
  y: number;
  size: number;
  /** How wide the name may run before it is cut short */
  maxWidth: number;
  shift: number;
  nameOpacity: number;
  nameY: number;
  /** In em */
  letterSpacing: number;
  subOpacity: number;
  ruleScale: number;
  ruleOpacity: number;
}

export interface SceneDotsFrame extends SceneFade {
  /** How many rounds are done; the one after them is the one being played */
  done: number;
  current: number;
  label: string;
}

// ─── The header, the dots, the pods ─────────────────────────────

/** The name: big in the middle, then settling into the corner as the cards arrive. Or in the corner all along. */
function headFrame(t: number, head: SceneHeadLayout, big: boolean, reduced: boolean): SceneHeadFrame {
  if (!big) {
    return { ...cornerHead(head), nameOpacity: 1, nameY: 0, letterSpacing: -0.01, subOpacity: 0, ruleScale: 0, ruleOpacity: 0 };
  }
  const subOpacity = seg(t, 600, 1100) * (1 - seg(t, 1300, 1700));
  const ruleOpacity = 1 - seg(t, 1300, 1700);
  if (reduced) {
    // Fades in big, out, and in again in the corner
    const settled = t >= 1500;
    const opacity = settled ? seg(t, 1500, 1900) : seg(t, 100, 900) * (1 - seg(t, 1300, 1500));
    const at = settled ? cornerHead(head) : { x: head.big.x, y: head.big.y, size: head.big.size, maxWidth: head.big.maxWidth, shift: -0.5 };
    return { ...at, nameOpacity: opacity, nameY: 0, letterSpacing: -0.01, subOpacity, ruleScale: 1, ruleOpacity: settled ? 0 : ruleOpacity * seg(t, 500, 1300) };
  }
  const k = inOut(seg(t, 1500, 2300));
  const rise = out3(seg(t, 100, 900));
  return {
    x: lerp(head.big.x, head.small.x, k),
    y: lerp(head.big.y, head.small.y, k),
    size: lerp(head.big.size, head.small.size, k),
    maxWidth: lerp(head.big.maxWidth, head.small.maxWidth, k),
    shift: lerp(-0.5, 0, k),
    nameOpacity: rise,
    nameY: (1 - rise) * 26,
    letterSpacing: lerp(0.08, -0.01, out3(seg(t, 100, 1300))),
    subOpacity,
    ruleScale: out3(seg(t, 500, 1300)),
    ruleOpacity,
  };
}

function cornerHead(head: SceneHeadLayout) {
  return { x: head.small.x, y: head.small.y, size: head.small.size, maxWidth: head.small.maxWidth, shift: 0 };
}

function fadeDown(t: number, at: number, reduced: boolean, by: number, over = 500): SceneFade {
  const k = out3(seg(t, at, at + over));
  return { opacity: k, y: reduced || k >= 1 ? 0 : (1 - k) * by };
}

function podFrames(t: number, at: number, count: number, reduced: boolean): SceneFade[] {
  return Array.from({ length: count }, (_, index) => fadeDown(t, at + index * 120, reduced, 16));
}

// ─── The deal ───────────────────────────────────────────────────

/** Where each card sits once it is dealt */
export interface SceneSeat {
  pod: number;
  seat: number;
}

/** A round's deal: the cards in the stack's order before the shuffle, where each sits, and the order they come off the stack */
export interface SceneDeal {
  seats: SceneSeat[];
  /** Card indexes, the first dealt first */
  order: number[];
  /** How many cards each pod gets */
  podSizes: number[];
}

/** The order cards come off the stack: one to each pod in turn, like dealing round a table */
export function sceneDealOrder(seats: readonly SceneSeat[], podCount: number): number[] {
  const most = seats.reduce((max, seat) => Math.max(max, seat.seat + 1), 0);
  const order: number[] = [];
  for (let seat = 0; seat < most; seat += 1) {
    for (let pod = 0; pod < podCount; pod += 1) {
      const card = seats.findIndex((candidate) => candidate.pod === pod && candidate.seat === seat);
      if (card >= 0) order.push(card);
    }
  }
  return order;
}

export interface SceneDealTimes {
  /** The stack has arrived and the shuffle starts */
  riffle: number;
  /** The first card leaves the stack */
  deal: number;
  /** The first card is turned over */
  turn: number;
  /** The last card is face up (and a beat more) */
  end: number;
  /** Milliseconds between cards leaving the stack */
  dealStep: number;
  mergeStep: number;
  podStep: number;
  seatStep: number;
}

/**
 * When the deal's beats fall, starting at t0. Eight cards keep the design's pace exactly; more
 * are dealt faster so a big event takes no longer, and many pods are turned over closer together.
 */
export function sceneDealTimes(deal: SceneDeal, t0: number, riffle: boolean): SceneDealTimes {
  const n = Math.max(1, deal.seats.length);
  const pods = Math.max(1, deal.podSizes.length);
  const most = Math.max(1, ...deal.podSizes);
  const pace = Math.min(1, 8 / n);
  const r0 = riffle ? t0 + 800 : t0;
  const r1 = riffle ? r0 + 650 : t0;
  const r2 = riffle ? r1 + 800 : t0;
  const dealAt = r2 + 150;
  const dealStep = 230 * pace;
  const podStep = pods > 1 ? Math.min(260, 780 / (pods - 1)) : 260;
  const seatStep = 140;
  const turn = dealAt + n * dealStep + 450;
  return {
    riffle: r0,
    deal: dealAt,
    turn,
    end: turn + pods * podStep + (most - 1) * seatStep + 420,
    dealStep,
    mergeStep: 70 * pace,
    podStep,
    seatStep,
  };
}

/** Cards land a little askew, each its own way */
const jitter = (k: number) => (((k * 37) % 7) - 3) * 0.9;

/**
 * Shuffle, deal and turn over, starting at t0. The stack slides up from below and riffles (when
 * `riffle`), each card arcs to its seat with a little spin, and they are turned over pod by pod,
 * seat by seat.
 */
function dealFrames(t: number, deal: SceneDeal, layout: SceneDealLayout, times: SceneDealTimes, riffle: boolean, t0: number, reduced: boolean): SceneCardFrame[] {
  const n = deal.seats.length;
  const cs = layout.cardScale;
  const { x: sx0, y: sy0 } = layout.stack;
  const arrive = riffle ? seg(t, t0, t0 + 700) : 1;
  const r1 = times.riffle + (riffle ? 650 : 0);

  return deal.seats.map((seated, pre) => {
    const k = deal.order.indexOf(pre);
    const place = layout.pods[seated.pod]?.seats[seated.seat] ?? layout.stack;
    const fs = times.turn + seated.pod * times.podStep + seated.seat * times.seatStep;
    const fk = seg(t, fs, fs + 420);
    if (reduced) {
      return { x: place.x, y: place.y, rotate: 0, scale: cs, flip: 0, z: 60 + k, opacity: fk };
    }

    let x = sx0;
    let y = sy0 - pre * 1.2;
    let r = 0;
    let z = 20 + (n - pre);
    let flip = 180;
    let s = 1;
    let o = 1;
    if (riffle) {
      // The stack slides up from below, then splits into two halves that riffle back together
      y += (1 - out3(arrive)) * 420;
      o = clamp01(arrive * 3);
      const half = pre < n / 2 ? -1 : 1;
      const split = inOut(seg(t, times.riffle, r1));
      const merge = inOut(seg(t, r1 + k * times.mergeStep, r1 + k * times.mergeStep + 320));
      x += half * 96 * cs * split * (1 - merge);
      r += half * 8 * split * (1 - merge);
      y -= 10 * split * (1 - merge);
      if (merge > 0) {
        y = lerp(y, sy0 - (n - k) * 1.2, merge);
        z = merge > 0.5 ? 40 + (n - k) : z;
      }
    } else {
      y = sy0 - (n - k) * 1.2;
      z = 40 + (n - k);
    }
    // Dealt: a short arc to its seat, a little spin, landing slightly askew
    const ds = times.deal + k * times.dealStep;
    const dk = seg(t, ds, ds + 380);
    if (dk > 0) {
      const e = out3(dk);
      x = lerp(x, place.x, e);
      y = lerp(y, place.y, e) - Math.sin(Math.PI * e) * 46;
      r = lerp(-24, jitter(k), e);
      z = 60 + k;
    }
    // Turned over, pod by pod, seat by seat
    if (fk > 0) {
      flip = 180 - 180 * inOut(fk);
      s = 1 + 0.08 * Math.sin(Math.PI * fk);
      r = lerp(jitter(k), 0, out3(fk));
    }
    return { x, y, rotate: r, scale: s * cs, flip, z, opacity: o };
  });
}

// ─── The event starts ───────────────────────────────────────────

export interface SceneDealFrame {
  head: SceneHeadFrame;
  dots: SceneDotsFrame;
  pods: SceneFade[];
  cards: SceneCardFrame[];
  /** Start round 1, on the organiser's phone */
  go: SceneFade;
}

export interface SceneOpenTimes {
  deal: SceneDealTimes;
  /** The scene is over: the last frame holds from here */
  length: number;
  /** The organiser's button comes in */
  go: number;
}

/** The opening's timeline: the name, then the deal from t = 1500 */
export function sceneOpenTimes(deal: SceneDeal): SceneOpenTimes {
  const times = sceneDealTimes(deal, 1500, true);
  return { deal: times, length: times.end + 2650, go: times.end + 1750 };
}

/** The event starts: its name, then the players' cards shuffled, dealt into round one's pods and turned over. */
export function sceneOpenFrame(t: number, deal: SceneDeal, layout: SceneDealLayout, reduced = false): SceneDealFrame {
  const times = sceneOpenTimes(deal);
  const dots = fadeDown(t, times.deal.end - 200, reduced, -10);
  return {
    head: headFrame(t, layout.head, true, reduced),
    dots: { ...dots, done: 0, current: 1, label: 'Round 1' },
    pods: podFrames(t, times.deal.deal, deal.podSizes.length, reduced),
    cards: dealFrames(t, deal, layout, times.deal, true, 1500, reduced),
    go: fadeDown(t, times.go, reduced, 16),
  };
}

// ─── Between rounds ─────────────────────────────────────────────

/** A player's row in the standings as the round's points come in */
export interface SceneStandingRow {
  /** Their place before the round and after it, 0 first */
  before: number;
  after: number;
  /** Their points before and after */
  from: number;
  to: number;
}

export interface SceneRowFrame {
  /** The row's top left */
  x: number;
  y: number;
  /** The place it shows, 1 first */
  rank: number;
  /** The points it shows, counting up */
  points: number;
  /** Whether the count is done: a draft's record shows the round's result then */
  counted: boolean;
  /** Places climbed (negative: fallen) and how much of that mark shows */
  moved: number;
  movedOpacity: number;
  /** The biggest climber, picked out */
  climber: boolean;
  opacity: number;
}

export interface SceneReseedFrame {
  head: SceneHeadFrame;
  dots: SceneDotsFrame;
  board: SceneFade;
  rows: SceneRowFrame[];
  pods: SceneFade[];
  cards: SceneCardFrame[];
}

export interface SceneReseedTimes {
  deal: SceneDealTimes;
  length: number;
}

export function sceneReseedTimes(deal: SceneDeal): SceneReseedTimes {
  const times = sceneDealTimes(deal, 5800, false);
  return { deal: times, length: times.end + 1000 };
}

/**
 * The biggest climber between two standings, best first: whoever went up the most places.
 * Nobody when nobody went up; of two who climbed as far, the one placed higher.
 */
export function sceneBiggestClimber(before: readonly string[], after: readonly string[]): string | null {
  let climber: string | null = null;
  let best = 0;
  for (let place = 0; place < after.length; place += 1) {
    const was = before.indexOf(after[place]);
    if (was >= 0 && was - place > best) {
      best = was - place;
      climber = after[place];
    }
  }
  return climber;
}

/**
 * A round is over: the standings come up, the points count in, the rows move to their new places
 * and the biggest climber is marked; then the board goes and the next round is dealt from them.
 * `climber` is the index of the biggest climber's row, or -1.
 */
export function sceneReseedFrame(
  t: number,
  rows: readonly SceneStandingRow[],
  climber: number,
  board: SceneBoardLayout,
  deal: SceneDeal,
  layout: SceneDealLayout,
  round: number,
  reduced = false,
): SceneReseedFrame {
  const times = sceneReseedTimes(deal);
  const show = out3(seg(t, 200, 900));
  const going = 1 - seg(t, 5600, 6100);
  const count = seg(t, 1400, 2400);
  const move = inOut(seg(t, 2500, 3500));
  const marked = seg(t, 3500, 3900);

  const rowFrames = rows.map((row, index): SceneRowFrame => {
    const a = board.slots[row.before] ?? board.slots[0];
    const b = board.slots[row.after] ?? board.slots[0];
    const k = reduced ? (move < 0.5 ? 0 : 1) : move;
    return {
      x: lerp(a.x, b.x, k),
      y: lerp(a.y, b.y, k),
      rank: (move < 0.5 ? row.before : row.after) + 1,
      points: Math.round(lerp(row.from, row.to, count)),
      counted: count >= 1,
      moved: row.before - row.after,
      movedOpacity: marked,
      climber: index === climber && t > 3600,
      // With reduced motion the rows fade out and back in at their new places
      opacity: reduced ? Math.abs(1 - 2 * move) : 1,
    };
  });

  const cardsIn = t < 6000 ? 0 : seg(t, 6000, 6300);
  const cards = dealFrames(t, deal, layout, times.deal, false, 5800, reduced).map((card) => ({
    ...card,
    opacity: reduced ? card.opacity : card.opacity * cardsIn,
  }));
  const dots = fadeDown(t, 300, reduced, -10);

  return {
    head: headFrame(t, layout.head, false, reduced),
    dots: {
      ...dots,
      done: round - 1,
      current: round,
      label: t < times.deal.end - 200 ? `Round ${round - 1} complete` : `Round ${round}`,
    },
    board: { opacity: show * going, y: reduced ? 0 : (1 - show) * 20 },
    rows: rowFrames,
    pods: podFrames(t, 6000, deal.podSizes.length, reduced),
    cards,
  };
}

// ─── The end ────────────────────────────────────────────────────

export const SCENE_CHAMP_LENGTH = 9200;

export interface ScenePodiumFrame {
  card: SceneCardFrame;
  /** The card's ring in the place's rarity colour: on once it is face up */
  ringed: boolean;
  /** "1st", "2nd", "3rd" under the card */
  place: SceneFade;
}

export interface SceneChampFrame {
  head: SceneHeadFrame;
  /** First, second, third (as many as there are) */
  podium: ScenePodiumFrame[];
  /** The champion's commander art behind it all */
  art: { opacity: number; scale: number };
  /** The champion's words, one line at a time: x is how far each still has to slide */
  lines: { opacity: number; x: number }[];
}

/** When each place is turned over: third, then second, then first */
const TURN_AT = [3100, 1900, 800];

/**
 * The end: third, second, then the winner turned over, and the winner takes the screen over
 * their commander's art. `places` is how many are on the podium (up to three).
 */
export function sceneChampFrame(t: number, places: number, layout: SceneChampLayout, head: SceneHeadLayout, reduced = false): SceneChampFrame {
  const grow = inOut(seg(t, 4300, 5400));
  // Second on the left, first in the middle, third on the right
  const spot = [1, 0, 2];
  const podium = Array.from({ length: Math.min(3, Math.max(0, places)) }, (_, index): ScenePodiumFrame => {
    const first = index === 0;
    const order = 2 - index; // third comes in first
    const at = TURN_AT[index];
    const fk = seg(t, at, at + (first ? 700 : 450));
    const inK = out3(seg(t, order * 140, order * 140 + 600));
    const where = layout.podium[spot[index]];
    const label = seg(t, at + 300, at + 700) * (1 - grow);
    const place: SceneFade = { opacity: label, y: 0 };

    if (reduced) {
      const shown = seg(t, at, at + 450);
      if (first) {
        // Fades out on the podium and back in, big, where the winner ends up
        const opacity = shown * (grow < 0.5 ? 1 - 2 * grow : 2 * grow - 1);
        const spotNow = grow >= 0.5 ? layout.winner : { ...where, scale: layout.podiumScale };
        return { card: { x: spotNow.x, y: spotNow.y, rotate: 0, scale: spotNow.scale, flip: 0, z: 50, opacity }, ringed: shown >= 1, place };
      }
      return {
        card: { x: where.x, y: where.y, rotate: 0, scale: layout.podiumScale, flip: 0, z: 30, opacity: shown * (1 - grow) },
        ringed: shown >= 1,
        place,
      };
    }

    let x = where.x;
    let y = where.y + (1 - inK) * 60 * layout.podiumScale;
    let s = layout.podiumScale;
    let o = inK;
    if (first) {
      y -= 18 * layout.podiumScale * out3(fk);
      x = lerp(x, layout.winner.x, grow);
      y = lerp(y, layout.winner.y, grow);
      s = lerp(layout.podiumScale * (1 + 0.06 * out3(fk)), layout.winner.scale, grow);
    } else {
      o *= 1 - grow;
      y += 40 * layout.podiumScale * grow;
    }
    return { card: { x, y, rotate: 0, scale: s, flip: 180 - 180 * inOut(fk), z: first ? 50 : 30, opacity: o }, ringed: fk >= 1, place };
  });

  const lines = Array.from({ length: 4 }, (_, index) => {
    const k = out3(seg(t, 5000 + index * 220, 5700 + index * 220));
    return { opacity: k, x: reduced ? 0 : (1 - k) * 24 };
  });

  return {
    head: headFrame(t, head, false, reduced),
    podium,
    art: { opacity: 0.5 * seg(t, 4300, 5600), scale: reduced ? 1 : lerp(1.12, 1, seg(t, 4300, 9500)) },
    lines,
  };
}

// ─── From the event ─────────────────────────────────────────────

/** A player as their card shows them */
export interface SceneCard {
  player_id: string;
  name: string;
  /** Their commander's art; without it the card is plain */
  art: string | null;
  /** Their deck, under their name */
  line: string | null;
}

interface SceneDeckLike {
  deck_name?: string | null;
  commander_image_url?: string | null;
}

/** What the scenes read of an event */
export interface SceneEventLike {
  /** "tournament" | "draft" */
  event_type: string;
  players: readonly { player_id: string; player_name: string }[];
  rounds: readonly {
    round_number: number;
    pods: readonly { pod_index: number; player_ids: readonly string[]; player_decks?: Readonly<Record<string, SceneDeckLike>> | null }[];
  }[];
  draft_decks?: readonly { player_id: string; commander_image_url?: string | null; name?: string | null; commander?: string | null }[] | null;
  standings: readonly { player_id: string; player_name: string; total_points: number; wins: number; round_points: readonly number[] }[];
}

/** A deck that stands in for a player who has not brought one to the event yet */
export type SceneDeckFallback = (playerId: string) => { art: string | null; line: string | null } | null | undefined;

/**
 * The deck a player brought to the event: the one they played most recently, or in a draft the
 * deck they registered, or else what `fallback` offers. Its art and its name.
 */
export function sceneDeckOf(event: Pick<SceneEventLike, 'rounds' | 'draft_decks'>, playerId: string, fallback?: SceneDeckFallback): { art: string | null; line: string | null } {
  const rounds = [...event.rounds].sort((a, b) => b.round_number - a.round_number);
  for (const round of rounds) {
    for (const pod of round.pods) {
      const deck = pod.player_decks?.[playerId];
      if (deck && (deck.commander_image_url || deck.deck_name)) {
        return { art: deck.commander_image_url || null, line: deck.deck_name || null };
      }
    }
  }
  const drafted = event.draft_decks?.find((deck) => deck.player_id === playerId);
  if (drafted) return { art: drafted.commander_image_url || null, line: drafted.commander || drafted.name || null };
  const stand = fallback?.(playerId);
  return { art: stand?.art ?? null, line: stand?.line ?? null };
}

/** The pod's decks as stand-ins: each player's first enabled deck with art */
export function sceneDeckFallback(
  decks: readonly { player_id: string; commander_image_url?: string | null; commander?: string | null; name?: string | null; disabled?: boolean | null }[],
): SceneDeckFallback {
  const byPlayer = new Map<string, { art: string | null; line: string | null }>();
  for (const deck of decks) {
    if (deck.disabled || !deck.commander_image_url || byPlayer.has(deck.player_id)) continue;
    byPlayer.set(deck.player_id, { art: deck.commander_image_url, line: deck.commander || deck.name || null });
  }
  return (playerId) => byPlayer.get(playerId);
}

export interface SceneDealPlan extends SceneDeal {
  /** The cards in the stack's order before the shuffle: the event's players, as listed, who have a seat */
  cards: SceneCard[];
  /** "Pod 1" or "Match 1" */
  podNames: string[];
}

/** A round's deal from the pods the server drew. A player without a seat (a draft's bye) is not dealt. */
export function sceneDealPlan(event: Pick<SceneEventLike, 'event_type' | 'players' | 'rounds' | 'draft_decks'>, roundNumber: number, fallback?: SceneDeckFallback): SceneDealPlan {
  const pods = [...(event.rounds.find((round) => round.round_number === roundNumber)?.pods ?? [])].sort((a, b) => a.pod_index - b.pod_index);
  const seatOf = new Map<string, SceneSeat>();
  pods.forEach((pod, index) => pod.player_ids.forEach((id, seat) => seatOf.set(id, { pod: index, seat })));
  const seated = event.players.filter((player) => seatOf.has(player.player_id));
  const seats = seated.map((player) => seatOf.get(player.player_id) as SceneSeat);
  const draft = event.event_type === 'draft';
  return {
    cards: seated.map((player) => ({ player_id: player.player_id, name: player.player_name, ...sceneDeckOf(event, player.player_id, fallback) })),
    seats,
    order: sceneDealOrder(seats, pods.length),
    podSizes: pods.map((pod) => pod.player_ids.length),
    podNames: pods.map((pod) => `${draft ? 'Match' : 'Pod'} ${pod.pod_index + 1}`),
  };
}

/** "8 players · 3 rounds" */
export function sceneSubline(players: number, rounds: number): string {
  const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;
  return `${plural(players, 'player')} · ${plural(rounds, 'round')}`;
}

export interface SceneStandingsPlan {
  rows: (SceneStandingRow & { player_id: string; name: string; fromScore: string; toScore: string })[];
  /** The biggest climber's row, or -1 */
  climber: number;
}

/** How the standings move over a round: before it and after it, and who climbed the most. */
export function sceneStandingsPlan(event: Pick<SceneEventLike, 'event_type' | 'standings'>, round: number): SceneStandingsPlan {
  const ranked = (through: number) => {
    const draft = event.event_type === 'draft';
    return event.standings
      .map((entry, index) => {
        const rounds = entry.round_points.slice(0, Math.max(0, through));
        const points = rounds.reduce((sum, value) => sum + value, 0);
        return { entry, index, points, score: draft ? `${points}–${rounds.length - points}` : String(points) };
      })
      .sort((a, b) => b.points - a.points || a.index - b.index);
  };
  const before = ranked(round - 1);
  const after = ranked(round);
  const beforeIds = before.map((row) => row.entry.player_id);
  const afterIds = after.map((row) => row.entry.player_id);
  const climberId = sceneBiggestClimber(beforeIds, afterIds);
  const rows = event.standings.map((entry) => {
    const was = before.find((row) => row.entry.player_id === entry.player_id)!;
    const now = after.find((row) => row.entry.player_id === entry.player_id)!;
    return {
      player_id: entry.player_id,
      name: entry.player_name,
      before: beforeIds.indexOf(entry.player_id),
      after: afterIds.indexOf(entry.player_id),
      from: was.points,
      to: now.points,
      fromScore: was.score,
      toScore: now.score,
    };
  });
  return { rows, climber: rows.findIndex((row) => row.player_id === climberId) };
}

export interface ScenePodiumPlace {
  player_id: string;
  name: string;
  /** "1st" */
  place: string;
}

export interface SceneChampionPlan {
  podium: ScenePodiumPlace[];
  /** The champion's figures: [points, wins] or a draft's [wins, losses], each with its word */
  figures: { value: number; word: string }[];
}

/** The event's top three and the champion's figures */
export function sceneChampionPlan(event: Pick<SceneEventLike, 'event_type' | 'standings'>): SceneChampionPlan {
  const ranked = event.standings.map((entry, index) => ({ entry, index })).sort((a, b) => b.entry.total_points - a.entry.total_points || a.index - b.index);
  const places = ['1st', '2nd', '3rd'];
  const podium = ranked.slice(0, 3).map(({ entry }, index) => ({ player_id: entry.player_id, name: entry.player_name, place: places[index] }));
  const champion = ranked[0]?.entry;
  const word = (count: number, one: string, many: string) => ({ value: count, word: count === 1 ? one : many });
  const figures = !champion
    ? []
    : event.event_type === 'draft'
      ? [word(champion.wins, 'win', 'wins'), word(champion.round_points.length - champion.wins, 'loss', 'losses')]
      : [word(champion.total_points, 'point', 'points'), word(champion.wins, 'win', 'wins')];
  return { podium, figures };
}
