import type { SkTypeface } from '@shopify/react-native-skia';
import { describe, expect, it } from 'vitest';

import { cssColor } from '@/features/dice/cssColor';
import { lookupIn } from '@/features/dice/fontLookup';
import { canvasSweep, parseFont, SkiaPen } from '@/features/dice/skiaPen';

const close = (got: ArrayLike<number>, want: number[]) => Array.from(got).forEach((v, i) => expect(v).toBeCloseTo(want[i], 3));

describe('cssColor', () => {
  it('reads hex in every length', () => {
    close(cssColor('#fff'), [1, 1, 1, 1]);
    close(cssColor('#0f08'), [0, 1, 0, 0x88 / 255]);
    close(cssColor('#FF8000'), [1, 0x80 / 255, 0, 1]);
    close(cssColor('#ff800040'), [1, 0x80 / 255, 0, 0x40 / 255]);
  });

  it('reads rgb and rgba, in numbers and percentages', () => {
    close(cssColor('rgb(255, 0, 51)'), [1, 0, 0.2, 1]);
    close(cssColor('rgba(0,0,0,0.5)'), [0, 0, 0, 0.5]);
    close(cssColor('rgba(100%, 50%, 0%, 25%)'), [1, 0.5, 0, 0.25]);
  });

  it('reads hsl and hsla', () => {
    close(cssColor('hsl(0, 100%, 50%)'), [1, 0, 0, 1]);
    close(cssColor('hsl(120, 100%, 50%)'), [0, 1, 0, 1]);
    close(cssColor('hsla(240, 100%, 50%, 0.3)'), [0, 0, 1, 0.3]);
    close(cssColor('hsl(480, 100%, 25%)'), [0, 0.5, 0, 1]);
    close(cssColor('hsl(0, 0%, 100%)'), [1, 1, 1, 1]);
  });

  it('reads the names the dice use, and anything else as transparent', () => {
    close(cssColor('transparent'), [0, 0, 0, 0]);
    close(cssColor('white'), [1, 1, 1, 1]);
    close(cssColor('black'), [0, 0, 0, 1]);
    close(cssColor('not a colour'), [0, 0, 0, 0]);
    close(cssColor('#12'), [0, 0, 0, 0]);
  });
});

describe('canvasSweep', () => {
  it('goes clockwise from start to end, a full turn at most', () => {
    expect(canvasSweep(0, Math.PI / 2)).toBeCloseTo(Math.PI / 2);
    expect(canvasSweep(Math.PI / 2, 0)).toBeCloseTo((3 * Math.PI) / 2);
    expect(canvasSweep(0, 2 * Math.PI)).toBeCloseTo(2 * Math.PI);
    expect(canvasSweep(0, 5 * Math.PI)).toBeCloseTo(2 * Math.PI);
  });

  it('goes the other way counterclockwise', () => {
    expect(canvasSweep(0, Math.PI / 2, true)).toBeCloseTo((-3 * Math.PI) / 2);
    expect(canvasSweep(Math.PI / 2, 0, true)).toBeCloseTo(-Math.PI / 2);
    expect(canvasSweep(0, -2 * Math.PI, true)).toBeCloseTo(-2 * Math.PI);
  });
});

describe('parseFont', () => {
  it('reads the fonts the dice ask for', () => {
    expect(parseFont('900 50px Archivo')).toEqual({ family: 'Archivo', weight: 900, size: 50 });
    expect(parseFont('700 12.5px Eczar')).toEqual({ family: 'Eczar', weight: 700, size: 12.5 });
    expect(parseFont('bold 12px Archivo')).toBeNull();
    expect(parseFont('12px Archivo')).toBeNull();
  });
});

describe('lookupIn', () => {
  const face = (name: string) => ({ name }) as unknown as SkTypeface;
  const faces = { 'Archivo-300': face('a300'), 'Archivo-900': face('a900'), 'Eczar-700': face('e700') };
  const lookup = lookupIn(faces);

  it('finds the cut, or the nearest weight of the family', () => {
    expect(lookup('Archivo', 900)).toBe(faces['Archivo-900']);
    expect(lookup('Archivo', 400)).toBe(faces['Archivo-300']);
    expect(lookup('Archivo', 800)).toBe(faces['Archivo-900']);
    expect(lookup('Eczar', 400)).toBe(faces['Eczar-700']);
    expect(lookup('Times', 400)).toBeNull();
  });
});

/** Enough of Skia and a canvas to watch what the pen does */
function fake(fonts = false) {
  const calls: string[] = [];
  const paints: Record<string, unknown>[] = [];
  const builder = () => {
    let empty = true;
    let fillType = 0;
    const b = {
      reset: () => ((empty = true), b),
      isEmpty: () => empty,
      moveTo: () => ((empty = false), b),
      lineTo: () => ((empty = false), b),
      close: () => b,
      addRect: () => ((empty = false), b),
      setFillType: (t: number) => ((fillType = t), b),
      build: () => ({ fillType }),
    };
    return b;
  };
  const Skia = {
    PathBuilder: { Make: builder },
    Paint: () => {
      const p: Record<string, unknown> = {};
      paints.push(p);
      const set = (k: string) => (v: unknown) => {
        p[k] = v;
      };
      return {
        setAntiAlias: set('antiAlias'),
        setStyle: set('style'),
        setColor: set('color'),
        setAlphaf: set('alpha'),
        setShader: set('shader'),
        setStrokeWidth: set('strokeWidth'),
        setStrokeJoin: set('join'),
        setStrokeCap: set('cap'),
        setStrokeMiter: set('miter'),
        setPathEffect: set('dash'),
        setImageFilter: set('shadow'),
        setBlendMode: set('blend'),
      };
    },
    XYWHRect: (x: number, y: number, width: number, height: number) => ({ x, y, width, height }),
    PathEffect: { MakeDash: (intervals: number[], phase: number) => ({ intervals, phase }) },
    Font: () => ({
      getGlyphIDs: (text: string) => Array.from(text, () => 0),
      getGlyphWidths: (ids: number[]) => ids.map(() => 10),
      getMetrics: () => ({ ascent: -8, descent: 2 }),
      getSize: () => 10,
    }),
    ImageFilter: {
      MakeDropShadow: (dx: number, dy: number, sx: number, sy: number) => ({ dx, dy, sx, sy }),
    },
    Shader: {
      MakeLinearGradient: (a: unknown, b: unknown, colors: unknown, pos: number[]) => ({ linear: pos }),
      MakeTwoPointConicalGradient: () => ({ radial: true }),
    },
  };
  const canvas = {
    save: () => calls.push('save'),
    restore: () => calls.push('restore'),
    translate: (x: number, y: number) => calls.push(`translate ${x} ${y}`),
    rotate: (deg: number) => calls.push(`rotate ${Math.round(deg)}`),
    scale: (x: number, y: number) => calls.push(`scale ${x} ${y}`),
    drawPath: (path: { fillType: number }) => calls.push(`path ${path.fillType}`),
    clipPath: (path: { fillType: number }, op: number, aa: boolean) => calls.push(`clip ${path.fillType} ${op} ${aa}`),
    drawRect: () => calls.push('rect'),
    drawText: (text: string, x: number, y: number) => calls.push(`text ${text} ${x} ${y}`),
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const pen = new SkiaPen(Skia as any, canvas as any, fonts ? () => ({}) as unknown as SkTypeface : () => null, 2);
  return { pen, calls, paints };
}

describe('SkiaPen', () => {
  it('keeps its settings on a stack, as a canvas does', () => {
    const { pen, calls } = fake();
    pen.fillStyle = '#f00';
    pen.globalAlpha = 0.5;
    pen.setLineDash([2, 4]);
    pen.save();
    pen.fillStyle = '#0f0';
    pen.globalAlpha = 0.25;
    pen.setLineDash([1]);
    pen.font = '900 20px Archivo';
    expect(pen.fillStyle).toBe('#0f0');
    pen.restore();
    expect(pen.fillStyle).toBe('#f00');
    expect(pen.globalAlpha).toBe(0.5);
    expect(pen.font).not.toBe('900 20px Archivo');
    expect(calls).toEqual(['save', 'restore']);
    // A restore with nothing saved does nothing
    pen.restore();
    expect(calls).toEqual(['save', 'restore']);
  });

  it('ignores settings a canvas would ignore', () => {
    const { pen } = fake();
    pen.lineWidth = 3;
    pen.lineWidth = -1;
    pen.lineWidth = NaN;
    pen.globalAlpha = 2;
    pen.shadowBlur = -4;
    pen.font = 'bold Archivo';
    expect(pen.lineWidth).toBe(3);
    expect(pen.globalAlpha).toBe(1);
    expect(pen.shadowBlur).toBe(0);
    expect(pen.font).toBe('400 10px Archivo');
  });

  it('turns the Skia canvas as it is turned', () => {
    const { pen, calls } = fake();
    pen.translate(10, 20);
    pen.rotate(Math.PI / 2);
    pen.scale(2, 3);
    expect(calls).toEqual(['translate 10 20', 'rotate 90', 'scale 2 3']);
  });

  it('fills and clips by the rule it is given', () => {
    const { pen, calls } = fake();
    pen.rect(0, 0, 10, 10);
    pen.fill('evenodd');
    pen.fill();
    pen.clip('evenodd');
    expect(calls).toEqual(['path 1', 'path 0', 'clip 1 1 true']);
  });

  it('paints a colour at the global alpha', () => {
    const { pen, paints } = fake();
    pen.fillStyle = 'rgba(255,0,0,0.5)';
    pen.globalAlpha = 0.5;
    pen.fillRect(0, 0, 1, 1);
    close(paints[0].color as Float32Array, [1, 0, 0, 0.25]);
  });

  it('puts a shadow in device pixels, whatever the drawing is scaled by', () => {
    const { pen, paints } = fake();
    pen.shadowColor = '#000';
    pen.shadowBlur = 8;
    pen.shadowOffsetY = 4;
    pen.scale(2, 2);
    pen.fillRect(0, 0, 1, 1);
    // Pixel ratio 2 times scale 2: the drawing's units are 4 device pixels
    expect(paints[0].shadow).toEqual({ dx: 0, dy: 1, sx: 1, sy: 1 });
  });

  it('draws no shadow when the shadow is clear', () => {
    const { pen, paints } = fake();
    pen.shadowColor = 'rgba(0,0,0,0)';
    pen.shadowBlur = 8;
    pen.fillRect(0, 0, 1, 1);
    expect(paints[0].shadow).toBeUndefined();
  });

  it('dashes a stroke, an odd dash list repeated as on a canvas', () => {
    const { pen, paints } = fake();
    pen.setLineDash([3]);
    pen.lineDashOffset = 1;
    pen.moveTo(0, 0);
    pen.lineTo(5, 5);
    pen.stroke();
    expect(paints[0].dash).toEqual({ intervals: [3, 3], phase: 1 });
  });

  it('sorts a gradient by its stops and passes it to Skia', () => {
    const { pen, paints } = fake();
    const g = pen.createLinearGradient(0, 0, 10, 0);
    g.addColorStop(1, '#fff');
    g.addColorStop(0, '#000');
    g.addColorStop(2, '#f00');
    pen.fillStyle = g;
    pen.fillRect(0, 0, 1, 1);
    expect(paints[0].shader).toEqual({ linear: [0, 1] });
  });

  it('caps a stroke as it is told, butt until then', () => {
    const { pen, paints } = fake();
    pen.moveTo(0, 0);
    pen.lineTo(5, 5);
    pen.stroke();
    pen.save();
    pen.lineCap = 'round';
    pen.stroke();
    pen.restore();
    pen.stroke();
    expect(paints.map((p) => p.cap)).toEqual([0, 1, 0]);
  });

  it('strokes text where it fills it', () => {
    const { pen, calls, paints } = fake(true);
    pen.font = '800 10px Archivo';
    pen.textAlign = 'center';
    pen.fillText('17', 0, 0);
    pen.strokeText('17', 0, 0);
    const texts = calls.filter((c) => c.startsWith('text'));
    expect(texts).toHaveLength(2);
    expect(texts[0]).toBe(texts[1]);
    expect(paints.map((p) => p.style)).toEqual([0, 1]);
  });
});
