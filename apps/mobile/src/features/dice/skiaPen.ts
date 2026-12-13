/**
 * Core's Pen (packages/core/src/dice/pen.ts) on a Skia canvas, behaving as a web canvas does, so
 * the phones draw the dice the way the website does:
 *
 * - Settings (styles, line, alpha, shadow, font, text alignment, dash) are kept by save and
 *   restore; the path being built is not, as on a canvas.
 * - Transforms go to the Skia canvas, which applies them when a path is drawn. Core never moves
 *   the pen while a path is being built, so that is the same as a canvas.
 * - Shadows are a drop shadow with sigma blur / 2, their blur and offset in device pixels as on
 *   a canvas: they don't grow or turn with the drawing. `pixelRatio` is how many device pixels
 *   one unit of the Skia canvas is.
 *
 * Only types are imported from Skia: the Skia object is handed in, so the same pen draws in the
 * app, headless in Node on CanvasKit, and against a fake in the tests.
 */
import type { Pen, PenGradient, PenStyle } from '@podpal/core';
import type { Skia as SkiaValue, SkCanvas, SkFont, SkPaint, SkPathBuilder, SkShader, SkTypeface } from '@shopify/react-native-skia';

import { cssColor } from './cssColor';

type SkiaApi = typeof SkiaValue;

// Skia's enum values, written out so this file needs nothing from Skia at run time
const FILL = 0;
const STROKE = 1;
const WINDING = 0;
const EVEN_ODD = 1;
const INTERSECT = 1;
const CLAMP = 0;
const CLEAR = 0;
const JOIN: Record<Pen['lineJoin'], number> = { miter: 0, round: 1, bevel: 2 };
const CAP: Record<Pen['lineCap'], number> = { butt: 0, round: 1, square: 2 };

/** A font the dice ask for: "<weight> <size>px <family>" */
export type DiceFontLookup = (family: string, weight: number) => SkTypeface | null;

interface Gradient extends PenGradient {
  kind: 'linear' | 'radial';
  args: number[];
  stops: { offset: number; color: string }[];
}

/** 2D affine matrix [a b c d e f]: x' = a x + c y + e, y' = b x + d y + f */
type Affine = [number, number, number, number, number, number];

interface State {
  fillStyle: PenStyle;
  strokeStyle: PenStyle;
  lineWidth: number;
  lineJoin: Pen['lineJoin'];
  lineCap: Pen['lineCap'];
  globalAlpha: number;
  shadowColor: string;
  shadowBlur: number;
  shadowOffsetX: number;
  shadowOffsetY: number;
  font: string;
  textAlign: Pen['textAlign'];
  textBaseline: Pen['textBaseline'];
  lineDash: number[];
  lineDashOffset: number;
  matrix: Affine;
}

const initialState = (): State => ({
  fillStyle: '#000',
  strokeStyle: '#000',
  lineWidth: 1,
  lineJoin: 'miter',
  lineCap: 'butt',
  globalAlpha: 1,
  shadowColor: 'rgba(0,0,0,0)',
  shadowBlur: 0,
  shadowOffsetX: 0,
  shadowOffsetY: 0,
  font: '400 10px Archivo',
  textAlign: 'left',
  textBaseline: 'alphabetic',
  lineDash: [],
  lineDashOffset: 0,
  matrix: [1, 0, 0, 1, 0, 0],
});

const multiply = (m: Affine, n: Affine): Affine => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
];

const DEG = 180 / Math.PI;
const TAU = Math.PI * 2;

/** The sweep a canvas draws from start to end, in radians: arc() and ellipse() */
export function canvasSweep(start: number, end: number, counterclockwise = false): number {
  if (!counterclockwise) {
    if (end - start >= TAU) return TAU;
    const s = (end - start) % TAU;
    return s < 0 ? s + TAU : s;
  }
  if (start - end >= TAU) return -TAU;
  const s = (start - end) % TAU;
  return -(s < 0 ? s + TAU : s);
}

const FONT = /^\s*(\d+)\s+(\d+(?:\.\d+)?)px\s+([A-Za-z]+)\s*$/;

/** "900 50px Archivo" to its family, weight and size */
export function parseFont(font: string): { family: string; weight: number; size: number } | null {
  const m = FONT.exec(font);
  return m ? { family: m[3], weight: Number(m[1]), size: Number(m[2]) } : null;
}

export class SkiaPen implements Pen {
  private s: State = initialState();
  private stack: State[] = [];
  private path: SkPathBuilder;
  private fonts = new Map<string, SkFont | null>();

  constructor(
    private readonly Skia: SkiaApi,
    private readonly canvas: SkCanvas,
    private readonly fontFor: DiceFontLookup,
    private readonly pixelRatio = 1,
  ) {
    this.path = Skia.PathBuilder.Make();
  }

  // ---- settings, kept by save and restore ----

  get fillStyle() { return this.s.fillStyle; }
  set fillStyle(v: PenStyle) { this.s.fillStyle = v; }
  get strokeStyle() { return this.s.strokeStyle; }
  set strokeStyle(v: PenStyle) { this.s.strokeStyle = v; }
  get lineWidth() { return this.s.lineWidth; }
  set lineWidth(v: number) { if (Number.isFinite(v) && v > 0) this.s.lineWidth = v; }
  get lineJoin() { return this.s.lineJoin; }
  set lineJoin(v: Pen['lineJoin']) { this.s.lineJoin = v; }
  get lineCap() { return this.s.lineCap; }
  set lineCap(v: Pen['lineCap']) { if (v in CAP) this.s.lineCap = v; }
  get globalAlpha() { return this.s.globalAlpha; }
  set globalAlpha(v: number) { if (Number.isFinite(v) && v >= 0 && v <= 1) this.s.globalAlpha = v; }
  get shadowColor() { return this.s.shadowColor; }
  set shadowColor(v: string) { this.s.shadowColor = v; }
  get shadowBlur() { return this.s.shadowBlur; }
  set shadowBlur(v: number) { if (Number.isFinite(v) && v >= 0) this.s.shadowBlur = v; }
  get shadowOffsetX() { return this.s.shadowOffsetX; }
  set shadowOffsetX(v: number) { if (Number.isFinite(v)) this.s.shadowOffsetX = v; }
  get shadowOffsetY() { return this.s.shadowOffsetY; }
  set shadowOffsetY(v: number) { if (Number.isFinite(v)) this.s.shadowOffsetY = v; }
  get font() { return this.s.font; }
  set font(v: string) { if (parseFont(v)) this.s.font = v; }
  get textAlign() { return this.s.textAlign; }
  set textAlign(v: Pen['textAlign']) { this.s.textAlign = v; }
  get textBaseline() { return this.s.textBaseline; }
  set textBaseline(v: Pen['textBaseline']) { this.s.textBaseline = v; }
  get lineDashOffset() { return this.s.lineDashOffset; }
  set lineDashOffset(v: number) { if (Number.isFinite(v)) this.s.lineDashOffset = v; }

  setLineDash(segments: number[]) {
    if (segments.some((x) => !Number.isFinite(x) || x < 0)) return;
    this.s.lineDash = segments.length % 2 ? [...segments, ...segments] : [...segments];
  }

  save() {
    this.stack.push({ ...this.s, lineDash: [...this.s.lineDash], matrix: [...this.s.matrix] as Affine });
    this.canvas.save();
  }

  restore() {
    const prev = this.stack.pop();
    if (!prev) return;
    this.s = prev;
    this.canvas.restore();
  }

  // ---- transforms ----

  translate(x: number, y: number) {
    this.s.matrix = multiply(this.s.matrix, [1, 0, 0, 1, x, y]);
    this.canvas.translate(x, y);
  }

  rotate(angle: number) {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    this.s.matrix = multiply(this.s.matrix, [c, s, -s, c, 0, 0]);
    this.canvas.rotate(angle * DEG, 0, 0);
  }

  scale(x: number, y: number) {
    this.s.matrix = multiply(this.s.matrix, [x, 0, 0, y, 0, 0]);
    this.canvas.scale(x, y);
  }

  // ---- the path ----

  beginPath() {
    this.path.reset();
  }

  closePath() {
    if (!this.path.isEmpty()) this.path.close();
  }

  moveTo(x: number, y: number) {
    this.path.moveTo(x, y);
  }

  lineTo(x: number, y: number) {
    if (this.path.isEmpty()) this.path.moveTo(x, y);
    else this.path.lineTo(x, y);
  }

  quadraticCurveTo(cpx: number, cpy: number, x: number, y: number) {
    if (this.path.isEmpty()) this.path.moveTo(cpx, cpy);
    this.path.quadTo(cpx, cpy, x, y);
  }

  bezierCurveTo(cp1x: number, cp1y: number, cp2x: number, cp2y: number, x: number, y: number) {
    if (this.path.isEmpty()) this.path.moveTo(cp1x, cp1y);
    this.path.cubicTo(cp1x, cp1y, cp2x, cp2y, x, y);
  }

  arcTo(x1: number, y1: number, x2: number, y2: number, radius: number) {
    if (this.path.isEmpty()) this.path.moveTo(x1, y1);
    this.path.arcToTangent(x1, y1, x2, y2, Math.max(0, radius));
  }

  rect(x: number, y: number, w: number, h: number) {
    this.path.addRect(this.Skia.XYWHRect(x, y, w, h));
  }

  arc(x: number, y: number, radius: number, start: number, end: number, counterclockwise = false) {
    this.ellipse(x, y, radius, radius, 0, start, end, counterclockwise);
  }

  ellipse(x: number, y: number, rx: number, ry: number, rotation: number, start: number, end: number, counterclockwise = false) {
    if (rx < 0 || ry < 0) return;
    const sweep = canvasSweep(start, end, counterclockwise);
    // A whole turn is drawn as two halves: Skia's arc treats a sweep of 360 as nothing
    const pieces = Math.abs(sweep) > Math.PI ? 2 : 1;
    const target = rotation === 0 ? this.path : this.Skia.PathBuilder.Make();
    const cx = rotation === 0 ? x : 0;
    const cy = rotation === 0 ? y : 0;
    const oval = this.Skia.XYWHRect(cx - rx, cy - ry, rx * 2, ry * 2);
    for (let i = 0; i < pieces; i++) {
      const from = start + (sweep / pieces) * i;
      target.arcToOval(oval, from * DEG, (sweep / pieces) * DEG, rotation !== 0 && i === 0);
    }
    if (rotation !== 0) {
      const c = Math.cos(rotation);
      const s = Math.sin(rotation);
      target.transform([c, -s, x, s, c, y, 0, 0, 1]);
      this.path.addPath(target.detach(), undefined, !this.path.isEmpty());
    }
  }

  // ---- drawing ----

  fill(fillRule: 'nonzero' | 'evenodd' = 'nonzero') {
    const path = this.built(fillRule);
    this.canvas.drawPath(path, this.paint(FILL));
  }

  stroke() {
    this.canvas.drawPath(this.built('nonzero'), this.paint(STROKE));
  }

  clip(fillRule: 'nonzero' | 'evenodd' = 'nonzero') {
    this.canvas.clipPath(this.built(fillRule), INTERSECT, true);
  }

  fillRect(x: number, y: number, w: number, h: number) {
    if (w === 0 || h === 0) return;
    this.canvas.drawRect(this.Skia.XYWHRect(x, y, w, h), this.paint(FILL));
  }

  clearRect(x: number, y: number, w: number, h: number) {
    const paint = this.Skia.Paint();
    paint.setBlendMode(CLEAR);
    this.canvas.drawRect(this.Skia.XYWHRect(x, y, w, h), paint);
  }

  fillText(text: string, x: number, y: number) {
    this.text(text, x, y, FILL);
  }

  strokeText(text: string, x: number, y: number) {
    this.text(text, x, y, STROKE);
  }

  createLinearGradient(x0: number, y0: number, x1: number, y1: number): PenGradient {
    return gradient('linear', [x0, y0, x1, y1]);
  }

  createRadialGradient(x0: number, y0: number, r0: number, x1: number, y1: number, r1: number): PenGradient {
    return gradient('radial', [x0, y0, r0, x1, y1, r1]);
  }

  // ---- helpers ----

  /** Text where a canvas puts it for the alignment and baseline, filled or stroked */
  private text(text: string, x: number, y: number, style: number) {
    const font = this.currentFont();
    if (!font) return;
    let dx = 0;
    if (this.s.textAlign !== 'left') {
      const width = font.getGlyphWidths(font.getGlyphIDs(text)).reduce((a, b) => a + b, 0);
      dx = this.s.textAlign === 'center' ? -width / 2 : -width;
    }
    let dy = 0;
    if (this.s.textBaseline === 'middle') {
      // The middle of the em square, as a canvas puts it: the em split between ascent and
      // descent in the font's own proportion
      const { ascent, descent } = font.getMetrics();
      const up = -ascent;
      if (up + descent > 0) dy = ((up - descent) / (up + descent)) * (font.getSize() / 2);
    }
    this.canvas.drawText(text, x + dx, y + dy, this.paint(style), font);
  }

  private built(fillRule: 'nonzero' | 'evenodd') {
    this.path.setFillType(fillRule === 'evenodd' ? EVEN_ODD : WINDING);
    return this.path.build();
  }

  private currentFont(): SkFont | null {
    const spec = parseFont(this.s.font);
    if (!spec) return null;
    const key = `${spec.family}-${spec.weight}-${spec.size}`;
    if (!this.fonts.has(key)) {
      const typeface = this.fontFor(spec.family, spec.weight);
      this.fonts.set(key, typeface ? this.Skia.Font(typeface, spec.size) : null);
    }
    return this.fonts.get(key) ?? null;
  }

  private paint(style: number): SkPaint {
    const { Skia } = this;
    const paint = Skia.Paint();
    paint.setAntiAlias(true);
    paint.setStyle(style);
    const source = style === FILL ? this.s.fillStyle : this.s.strokeStyle;
    if (typeof source === 'string') {
      const [r, g, b, a] = cssColor(source);
      paint.setColor(Float32Array.of(r, g, b, a * this.s.globalAlpha));
    } else {
      const shader = this.shader(source as Gradient);
      if (shader) paint.setShader(shader);
      paint.setAlphaf(this.s.globalAlpha);
    }
    if (style === STROKE) {
      paint.setStrokeWidth(this.s.lineWidth);
      paint.setStrokeJoin(JOIN[this.s.lineJoin]);
      paint.setStrokeCap(CAP[this.s.lineCap]);
      paint.setStrokeMiter(10);
      if (this.s.lineDash.length > 0 && this.s.lineDash.some((d) => d > 0)) {
        paint.setPathEffect(Skia.PathEffect.MakeDash(this.s.lineDash, this.s.lineDashOffset));
      }
    }
    const shadow = this.shadow();
    if (shadow) paint.setImageFilter(shadow);
    return paint;
  }

  private shader(g: Gradient): SkShader | null {
    const { Skia } = this;
    if (g.stops.length === 0) return null;
    const stops = [...g.stops].sort((a, b) => a.offset - b.offset);
    const colors = stops.map((s) => {
      const [r, g2, b, a] = cssColor(s.color);
      return Float32Array.of(r, g2, b, a);
    });
    const pos = stops.map((s) => s.offset);
    if (stops.length === 1) {
      colors.push(colors[0]);
      pos.push(1);
    }
    const a = g.args;
    if (g.kind === 'linear') {
      return Skia.Shader.MakeLinearGradient({ x: a[0], y: a[1] }, { x: a[2], y: a[3] }, colors, pos, CLAMP);
    }
    return Skia.Shader.MakeTwoPointConicalGradient({ x: a[0], y: a[1] }, a[2], { x: a[3], y: a[4] }, a[5], colors, pos, CLAMP);
  }

  /** The drop shadow for the current settings, its blur and offset in device pixels */
  private shadow() {
    const { shadowBlur, shadowOffsetX, shadowOffsetY } = this.s;
    const [r, g, b, a] = cssColor(this.s.shadowColor);
    if (a === 0 || (shadowBlur === 0 && shadowOffsetX === 0 && shadowOffsetY === 0)) return null;
    const [ma, mb, mc, md] = this.s.matrix;
    const pr = this.pixelRatio;
    const det = ma * md - mb * mc;
    if (det === 0) return null;
    const scale = Math.sqrt(Math.abs(det)) * pr;
    // Device offset to the drawing's own units: the inverse of the matrix's linear part
    const ox = shadowOffsetX / pr;
    const oy = shadowOffsetY / pr;
    const dx = (md * ox - mc * oy) / det;
    const dy = (-mb * ox + ma * oy) / det;
    const sigma = shadowBlur / 2 / scale;
    const color = Float32Array.of(r, g, b, a);
    return this.Skia.ImageFilter.MakeDropShadow(dx, dy, sigma, sigma, color, null);
  }
}

function gradient(kind: Gradient['kind'], args: number[]): Gradient {
  const stops: Gradient['stops'] = [];
  return {
    kind,
    args,
    stops,
    addColorStop(offset: number, color: string) {
      if (!Number.isFinite(offset) || offset < 0 || offset > 1) return;
      stops.push({ offset, color });
    },
  };
}
