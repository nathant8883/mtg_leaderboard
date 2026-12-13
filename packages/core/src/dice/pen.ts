/**
 * The drawing surface the dice are drawn on: the part of the web's CanvasRenderingContext2D they
 * use, with the same meaning. The website hands over a canvas's context; the phones implement it
 * on Skia. Everything a die draws goes through these calls, so both draw the same picture.
 *
 * Fonts are named the CSS way, "<weight> <size>px <family>", with family Archivo or Eczar.
 * globalAlpha, shadows, line settings (width, join, cap, dash), fill and stroke styles are state kept by save and restore,
 * as on a canvas, and none of them multiply: setting one replaces it.
 */

export interface PenGradient {
  addColorStop(offset: number, color: string): void;
}

export type PenStyle = string | PenGradient;

export interface Pen {
  fillStyle: PenStyle;
  strokeStyle: PenStyle;
  lineWidth: number;
  lineJoin: 'round' | 'bevel' | 'miter';
  lineCap: 'butt' | 'round' | 'square';
  globalAlpha: number;
  shadowColor: string;
  shadowBlur: number;
  shadowOffsetX: number;
  shadowOffsetY: number;
  font: string;
  textAlign: 'center' | 'left' | 'right';
  textBaseline: 'middle' | 'alphabetic';
  lineDashOffset: number;

  save(): void;
  restore(): void;
  translate(x: number, y: number): void;
  rotate(angle: number): void;
  scale(x: number, y: number): void;

  beginPath(): void;
  closePath(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  arc(x: number, y: number, radius: number, start: number, end: number, counterclockwise?: boolean): void;
  arcTo(x1: number, y1: number, x2: number, y2: number, radius: number): void;
  ellipse(x: number, y: number, rx: number, ry: number, rotation: number, start: number, end: number, counterclockwise?: boolean): void;
  quadraticCurveTo(cpx: number, cpy: number, x: number, y: number): void;
  bezierCurveTo(cp1x: number, cp1y: number, cp2x: number, cp2y: number, x: number, y: number): void;
  rect(x: number, y: number, w: number, h: number): void;

  fill(fillRule?: 'nonzero' | 'evenodd'): void;
  stroke(): void;
  clip(fillRule?: 'nonzero' | 'evenodd'): void;
  fillRect(x: number, y: number, w: number, h: number): void;
  clearRect(x: number, y: number, w: number, h: number): void;
  fillText(text: string, x: number, y: number): void;
  strokeText(text: string, x: number, y: number): void;
  setLineDash(segments: number[]): void;

  createLinearGradient(x0: number, y0: number, x1: number, y1: number): PenGradient;
  createRadialGradient(x0: number, y0: number, r0: number, x1: number, y1: number, r1: number): PenGradient;
}
