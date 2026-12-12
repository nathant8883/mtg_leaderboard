/** Drawing helpers the dice share. Units are the die's own: a 96 block centred on 0, 0. */
import type { Pen, PenStyle } from './pen';

export const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
/** How far t is through a to b, 0-1 */
export const seg = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
export const out3 = (x: number) => 1 - Math.pow(1 - clamp(x), 3);
/** A seeded random list: the same seed gives the same numbers on every frame and platform */
export const seeded = (seed: number) => {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
};

/** A time far enough off to count as never: keeps seg() at 0 without NaN */
export const NEVER = 1e9;

export const S = 96;
export const H = S / 2;

/** A rounded rectangle path, each corner its own radius when r is a list (top left, top right, bottom right, bottom left) */
export function rr(p: Pen, x: number, y: number, w: number, h: number, r: number | [number, number, number, number]) {
  p.beginPath();
  addRr(p, x, y, w, h, r);
}

/** Add a rounded rectangle to the path being built */
export function addRr(p: Pen, x: number, y: number, w: number, h: number, r: number | [number, number, number, number]) {
  const [tl, tr, br, bl] = typeof r === 'number' ? [r, r, r, r] : r;
  p.moveTo(x + tl, y);
  p.arcTo(x + w, y, x + w, y + h, tr);
  p.arcTo(x + w, y + h, x, y + h, br);
  p.arcTo(x, y + h, x, y, bl);
  p.arcTo(x, y, x + w, y, tl);
  p.closePath();
}

/** The die's block, inset by `by` */
export function block(p: Pen, r: number | [number, number, number, number] = 16, by = 0) {
  rr(p, -H + by, -H + by, S - by * 2, S - by * 2, typeof r === 'number' ? Math.max(0, r - by) : r);
}

export function shadow(p: Pen, color: string, blur: number, dx = 0, dy = 0) {
  p.shadowColor = color;
  p.shadowBlur = blur;
  p.shadowOffsetX = dx;
  p.shadowOffsetY = dy;
}

export function noShadow(p: Pen) {
  shadow(p, 'rgba(0,0,0,0)', 0);
}

/** The block's path moved by dx, dy, added to the path being built */
export const blockAt = (r: number | [number, number, number, number] = 16, by = 0) => (p: Pen) => (dx: number, dy: number) =>
  addRr(p, -H + by + dx, -H + by + dy, S - by * 2, S - by * 2, typeof r === 'number' ? Math.max(0, r - by) : r);

/** Clip to everything outside a shape: CSS paints a box's shadows and glows only outside it */
function outside(p: Pen, shape: (dx: number, dy: number) => void) {
  p.beginPath();
  p.rect(-400, -400, 800, 800);
  shape(0, 0);
  p.clip('evenodd');
}

/** A shadow below a shape (CSS box-shadow 0 dy blur color) */
export function castShadow(p: Pen, shape: (dx: number, dy: number) => void, color: string, blur: number, dy: number) {
  p.save();
  outside(p, shape);
  p.beginPath();
  shape(0, 0);
  p.fillStyle = '#000';
  shadow(p, color, blur, 0, dy);
  p.fill();
  p.restore();
}

/**
 * An inner shadow (CSS box-shadow inset dx dy blur color): a band of colour along the edge the
 * light leaves, softened by the blur. `shape(dx, dy)` adds the shape's path moved by dx, dy.
 */
export function inset(p: Pen, shape: (dx: number, dy: number) => void, dx: number, dy: number, blur: number, color: string) {
  p.save();
  p.beginPath();
  shape(0, 0);
  p.clip();
  p.beginPath();
  p.rect(-400, -400, 800, 800);
  shape(dx, dy);
  p.fillStyle = color;
  if (blur > 0) shadow(p, color, blur);
  p.fill('evenodd');
  p.restore();
}

/** A ring outside the block (CSS box-shadow 0 0 0 width color) */
export function ring(p: Pen, r: number, width: number, color: string) {
  p.save();
  rr(p, -H - width / 2, -H - width / 2, S + width, S + width, r + width / 2);
  p.strokeStyle = color;
  p.lineWidth = width;
  p.stroke();
  p.restore();
}

/** A glow around a shape (CSS box-shadow 0 0 blur color) */
export function glow(p: Pen, shape: (dx: number, dy: number) => void, blur: number, color: string) {
  p.save();
  outside(p, shape);
  p.beginPath();
  shape(0, 0);
  p.fillStyle = '#000';
  shadow(p, color, blur);
  p.fill();
  p.restore();
}

export interface TextShadow {
  dy?: number;
  blur?: number;
  color: string;
}

/** The face's number, centred, with CSS-like text shadows drawn under it */
export function face(p: Pen, value: number | string, font: string, fill: PenStyle, shadows: TextShadow[] = [], y = 3) {
  p.save();
  p.font = font;
  p.textAlign = 'center';
  p.textBaseline = 'middle';
  const text = String(value);
  for (const s of shadows) {
    p.save();
    p.fillStyle = s.blur ? fill : s.color;
    if (s.blur) shadow(p, s.color, s.blur);
    p.fillText(text, 0, y + (s.dy ?? 0));
    p.restore();
  }
  p.fillStyle = fill;
  p.fillText(text, 0, y);
  p.restore();
}
