/**
 * Draw a seat's die at a moment of the first-player roll, on web and phones alike.
 *
 * The scene covers the seat (w by h, origin top left) and the die sits in its middle at `size`.
 * Everything is drawn in Milo's units, where the die is 96 (84 for the colour pairs), and scaled
 * to fit, so a die's win grows and shrinks with the seat. The caller clears the surface and sets up its pixel ratio;
 * the scene is clipped to the seat's rounded corners.
 */
import { dieOf, dieSkin, type CalmDieId, type DieId, type LoudDieId, type PairDieId, type TribeDieId } from './catalog';
import { drawCalmDie } from './calm';
import { NEVER, rr, S } from './kit';
import { drawLoudDie, type LoudMoment } from './loud';
import { drawPairDie, PAIR_S } from './pairs';
import type { Pen } from './pen';
import { drawTribeDie } from './tribes';
import { rollFace, rollTicks } from './timing';
import { getSeatColor } from '../utils/seatColors';

export interface DieFrame {
  die: DieId | string | null | undefined;
  /** The seat, in px */
  w: number;
  h: number;
  /** The seat's corner radius, in px */
  radius?: number;
  /** The die's side, in px */
  size: number;
  /** Seat number, 1-6: its colour, and how its faces vary from the others' */
  seat: number;
  /** ms since this die began rolling */
  t: number;
  /** ms after it began that it lands */
  landAt: number;
  /** Its own face once it has one */
  value: number | null;
  /** ms after it began that it won, or that it lost; null until then */
  winAt?: number | null;
  lostAt?: number | null;
}

/** The die's side for a seat: today's 80, smaller on a small seat */
export function dieSizeFor(w: number, h: number): number {
  return Math.round(Math.max(40, Math.min(80, Math.min(w, h) * 0.5)));
}

/** Draw the die and what it does to its seat at this moment */
export function drawDie(p: Pen, f: DieFrame) {
  const skin = dieSkin(f.die);
  const k = f.size / (skin.family === 'pair' ? PAIR_S : S);
  const w = f.w / k;
  const h = f.h / k;
  const winAt = f.winAt ?? NEVER;
  const lost = f.lostAt != null && f.t >= f.lostAt;
  const slow = skin.family === 'calm' ? 160 : 170;
  const value = rollFace(f.t, f.landAt, f.value, f.seat, slow);

  p.save();
  p.scale(k, k);
  rr(p, 0, 0, w, h, (f.radius ?? 16) / k);
  p.clip();
  if (lost) p.globalAlpha = 0.55;
  const moment: LoudMoment = { t: f.t, land: f.landAt, win: winAt, face: value, w, h, seed: f.seat };
  if (skin.family === 'loud') {
    drawLoudDie(p, skin.id as LoudDieId, moment);
  } else if (skin.family === 'tribe') {
    drawTribeDie(p, skin.id as TribeDieId, moment);
  } else if (skin.family === 'pair') {
    drawPairDie(p, skin.id as PairDieId, moment);
  } else {
    const ticks = rollTicks(f.t, f.landAt, slow);
    const prev = ticks.n > 0 ? rollFace(Math.max(0, f.t - ticks.since - 1), f.landAt, null, f.seat, slow) : value;
    p.translate(w / 2, h / 2);
    drawCalmDie(p, skin.id as CalmDieId, {
      t: f.t,
      landAt: f.landAt,
      winAt,
      face: value,
      prev,
      since: ticks.since,
      interval: ticks.interval,
      tick: ticks.n,
      seat: getSeatColor(f.seat).primary,
      seed: f.seat,
    });
  }
  p.restore();
}

/** Customize's preview: the roll, the landing and the win, over and over */
export const PREVIEW_LOOP_MS = 4200;
const PREVIEW_LAND = 1400;
const PREVIEW_WIN = 2000;

/** The preview's frame `elapsed` ms after it started showing */
export function previewFrame(die: DieId | string, elapsed: number, seat: number, w: number, h: number, size?: number): DieFrame {
  const skin = dieSkin(dieOf(die));
  return {
    die: skin.id,
    w,
    h,
    size: size ?? dieSizeFor(w, h),
    seat,
    t: elapsed % PREVIEW_LOOP_MS,
    landAt: PREVIEW_LAND,
    value: skin.face,
    winAt: PREVIEW_WIN,
  };
}

/** A still of the die at rest, landed on its face: Customize's tiles and your seat */
export function restingFrame(die: DieId | string, seat: number, w: number, h: number, size?: number): DieFrame {
  const skin = dieSkin(dieOf(die));
  return { die: skin.id, w, h, size: size ?? dieSizeFor(w, h), seat, t: 3000, landAt: 1000, value: skin.face };
}
