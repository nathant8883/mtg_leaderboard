import { describe, expect, it } from 'vitest';
import { LOADING_CYCLE_MS, LOADING_STILL_MS, loadingKnotStill, loadingKnotTimeline } from '../src';

/**
 * setT from the design's screens/loading.html with the DOM taken out: the same
 * arithmetic, returning what it would have written to the page.
 */
function mockSetT(time: number) {
  const CYCLE = 3400;
  const clamp = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
  const out = (x: number) => 1 - Math.pow(1 - clamp(x), 3);
  const back = (x: number) => { x = clamp(x); const c = 1.7; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
  const t = time % CYCLE;
  const g = (t - 760) / 900;
  return {
    petals: [0, 1, 2, 3].map((i) => {
      const x = (t - 120 - i * 150) / 420;
      return { opacity: out(x * 1.6), scale: 0.55 + 0.45 * back(x) };
    }),
    glow: { opacity: clamp(g * 2) * (1 - clamp((t - 1900) / 900) * 0.6), scale: 0.7 + 0.4 * out(g) },
    wordmark: { opacity: out((t - 700) / 420), translateY: 10 * (1 - out((t - 700) / 420)) },
    bar: { opacity: out((t - 900) / 300), fill: out((t - 1000) / 1700) },
    opacity: 1 - clamp((t - 3000) / 400),
  };
}

describe('loadingKnotTimeline', () => {
  it('loops every 3400ms', () => {
    expect(LOADING_CYCLE_MS).toBe(3400);
    expect(loadingKnotTimeline(LOADING_CYCLE_MS)).toEqual(loadingKnotTimeline(0));
    expect(loadingKnotTimeline(LOADING_CYCLE_MS * 3 + 1234)).toEqual(loadingKnotTimeline(1234));
  });

  it('is the mock\'s setT, frame for frame', () => {
    for (let t = 0; t <= LOADING_CYCLE_MS * 2 + 200; t += 11) {
      const mock = mockSetT(t);
      const frame = loadingKnotTimeline(t);
      frame.petals.forEach((petal, i) => {
        expect(petal.opacity, `petal ${i} opacity at ${t}`).toBeCloseTo(mock.petals[i].opacity, 10);
        expect(petal.scale, `petal ${i} scale at ${t}`).toBeCloseTo(mock.petals[i].scale, 10);
      });
      expect(frame.glow.opacity, `glow opacity at ${t}`).toBeCloseTo(mock.glow.opacity, 10);
      expect(frame.glow.scale, `glow scale at ${t}`).toBeCloseTo(mock.glow.scale, 10);
      expect(frame.wordmark.opacity, `wordmark opacity at ${t}`).toBeCloseTo(mock.wordmark.opacity, 10);
      expect(frame.wordmark.translateY, `wordmark y at ${t}`).toBeCloseTo(mock.wordmark.translateY, 10);
      expect(frame.bar.opacity, `bar opacity at ${t}`).toBeCloseTo(mock.bar.opacity, 10);
      expect(frame.bar.fill, `bar fill at ${t}`).toBeCloseTo(mock.bar.fill, 10);
      expect(frame.opacity, `screen opacity at ${t}`).toBeCloseTo(mock.opacity, 10);
    }
  });

  it('starts empty: four closed petals, no glow, no wordmark, no bar', () => {
    const frame = loadingKnotTimeline(0);
    expect(frame.petals).toHaveLength(4);
    for (const petal of frame.petals) {
      expect(petal.opacity).toBe(0);
      expect(petal.scale).toBeCloseTo(0.55, 12);
    }
    expect(frame.glow.opacity).toBe(0);
    expect(frame.glow.scale).toBeCloseTo(0.7, 12);
    expect(frame.wordmark).toEqual({ opacity: 0, translateY: 10 });
    expect(frame.bar).toEqual({ opacity: 0, fill: 0 });
    expect(frame.opacity).toBe(1);
  });

  it('blooms the petals in turn, 150ms apart, each past full size and back', () => {
    // Top, right, bottom, left
    for (let i = 0; i < 4; i++) {
      const start = 120 + i * 150;
      expect(loadingKnotTimeline(start).petals[i].opacity).toBe(0);
      expect(loadingKnotTimeline(start + 420).petals[i]).toEqual({ opacity: 1, scale: 1 });
      // Opacity lands first (420 / 1.6), while the petal is still growing
      expect(loadingKnotTimeline(start + 263).petals[i].opacity).toBe(1);
      // The overshoot
      expect(loadingKnotTimeline(start + 300).petals[i].scale).toBeGreaterThan(1);
    }
    const mid = loadingKnotTimeline(400).petals.map((p) => p.opacity);
    expect(mid[0]).toBeGreaterThan(mid[1]);
    expect(mid[1]).toBeGreaterThan(mid[2]);
    expect(mid[2]).toBe(0);
    expect(mid[3]).toBe(0);
  });

  it('raises the glow behind the knot, then eases it back', () => {
    expect(loadingKnotTimeline(760).glow.opacity).toBe(0);
    expect(loadingKnotTimeline(760 + 450).glow.opacity).toBe(1);
    expect(loadingKnotTimeline(760 + 900).glow.scale).toBeCloseTo(1.1, 12);
    expect(loadingKnotTimeline(1900).glow.opacity).toBe(1);
    expect(loadingKnotTimeline(2800).glow.opacity).toBeCloseTo(0.4, 12);
  });

  it('brings in the wordmark, then the bar, and fills it', () => {
    expect(loadingKnotTimeline(700).wordmark).toEqual({ opacity: 0, translateY: 10 });
    expect(loadingKnotTimeline(700 + 420).wordmark).toEqual({ opacity: 1, translateY: 0 });
    expect(loadingKnotTimeline(900).bar.opacity).toBe(0);
    expect(loadingKnotTimeline(1200).bar.opacity).toBe(1);
    expect(loadingKnotTimeline(1000).bar.fill).toBe(0);
    expect(loadingKnotTimeline(1000 + 850).bar.fill).toBe(0.875);
    expect(loadingKnotTimeline(2700).bar.fill).toBe(1);
  });

  it('dims the whole screen away over the last 400ms', () => {
    expect(loadingKnotTimeline(3000).opacity).toBe(1);
    expect(loadingKnotTimeline(3200).opacity).toBe(0.5);
    expect(loadingKnotTimeline(3399).opacity).toBeLessThan(0.01);
  });

  it('treats time before the start, or no time at all, as the start', () => {
    expect(loadingKnotTimeline(-50)).toEqual(loadingKnotTimeline(0));
    expect(loadingKnotTimeline(NaN)).toEqual(loadingKnotTimeline(0));
    expect(loadingKnotTimeline(Infinity)).toEqual(loadingKnotTimeline(0));
  });
});

describe('loadingKnotStill', () => {
  it('is the frame the mock shows at rest: everything in, the bar full, nothing faded', () => {
    expect(LOADING_STILL_MS).toBe(2800);
    const still = loadingKnotStill();
    expect(still).toEqual(loadingKnotTimeline(2800));
    expect(still.petals).toEqual([
      { opacity: 1, scale: 1 }, { opacity: 1, scale: 1 }, { opacity: 1, scale: 1 }, { opacity: 1, scale: 1 },
    ]);
    expect(still.wordmark).toEqual({ opacity: 1, translateY: 0 });
    expect(still.bar).toEqual({ opacity: 1, fill: 1 });
    expect(still.opacity).toBe(1);
  });
});
