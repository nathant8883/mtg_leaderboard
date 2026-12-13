/**
 * CSS colour strings, as the dice write them (#hex, rgb(a), hsl(a)), to red, green, blue and alpha
 * from 0 to 1. Parsed here rather than by Skia so the dice's colours are worked out the same way
 * as a web canvas does, every frame, and cached: a die repeats the same few strings.
 */

export type Rgba = readonly [number, number, number, number];

const TRANSPARENT: Rgba = [0, 0, 0, 0];
const cache = new Map<string, Rgba>();

const clamp01 = (x: number) => (Number.isFinite(x) ? Math.max(0, Math.min(1, x)) : 0);

/** A channel 0-255 (or a percentage) to 0-1 */
function channel(s: string): number {
  const t = s.trim();
  return t.endsWith('%') ? clamp01(parseFloat(t) / 100) : clamp01(parseFloat(t) / 255);
}

/** An alpha or a saturation/lightness: a number 0-1, or a percentage */
function unit(s: string): number {
  const t = s.trim();
  return t.endsWith('%') ? clamp01(parseFloat(t) / 100) : clamp01(parseFloat(t));
}

function hue(m1: number, m2: number, h: number): number {
  if (h < 0) h += 1;
  if (h > 1) h -= 1;
  if (h * 6 < 1) return m1 + (m2 - m1) * h * 6;
  if (h * 2 < 1) return m2;
  if (h * 3 < 2) return m1 + (m2 - m1) * (2 / 3 - h) * 6;
  return m1;
}

function hsl(h: number, s: number, l: number): [number, number, number] {
  const turn = (((h / 360) % 1) + 1) % 1;
  const m2 = l <= 0.5 ? l * (s + 1) : l + s - l * s;
  const m1 = l * 2 - m2;
  return [hue(m1, m2, turn + 1 / 3), hue(m1, m2, turn), hue(m1, m2, turn - 1 / 3)];
}

function hex(s: string): Rgba | null {
  const h = s.slice(1);
  if (!/^[0-9a-f]+$/i.test(h)) return null;
  const n = (a: string) => parseInt(a, 16) / 255;
  if (h.length === 3 || h.length === 4) {
    const [r, g, b, a = 'f'] = h.split('');
    return [n(r + r), n(g + g), n(b + b), n(a + a)];
  }
  if (h.length === 6 || h.length === 8) {
    return [n(h.slice(0, 2)), n(h.slice(2, 4)), n(h.slice(4, 6)), h.length === 8 ? n(h.slice(6, 8)) : 1];
  }
  return null;
}

function parse(input: string): Rgba {
  const s = input.trim().toLowerCase();
  if (s.startsWith('#')) return hex(s) ?? TRANSPARENT;
  const m = /^(rgba?|hsla?)\((.*)\)$/.exec(s);
  if (!m) return s === 'transparent' ? TRANSPARENT : s === 'white' ? [1, 1, 1, 1] : s === 'black' ? [0, 0, 0, 1] : TRANSPARENT;
  const parts = m[2].split(',');
  if (parts.length !== 3 && parts.length !== 4) return TRANSPARENT;
  const alpha = parts.length === 4 ? unit(parts[3]) : 1;
  if (m[1].startsWith('rgb')) return [channel(parts[0]), channel(parts[1]), channel(parts[2]), alpha];
  const h = parseFloat(parts[0]);
  if (!Number.isFinite(h)) return TRANSPARENT;
  const [r, g, b] = hsl(h, unit(parts[1]), unit(parts[2]));
  return [r, g, b, alpha];
}

/** A CSS colour as red, green, blue and alpha, 0-1. Anything it can't read is transparent. */
export function cssColor(input: string): Rgba {
  let rgba = cache.get(input);
  if (!rgba) {
    rgba = parse(input);
    if (cache.size > 4000) cache.clear();
    cache.set(input, rgba);
  }
  return rgba;
}
