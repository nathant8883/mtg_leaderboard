import { describe, expect, it } from 'vitest';

import { learnFoot, learnPage, learnShotSizes } from '@/features/learn/learnLogic';

describe('learnFoot', () => {
  it('is Next on every panel but the last', () => {
    for (let index = 0; index < 5; index += 1) {
      expect(learnFoot(index, 6, false)).toBe('next');
      expect(learnFoot(index, 6, true)).toBe('next');
    }
  });

  it('ends in Done for someone in a pod, and Start a pod with Join for someone without one', () => {
    expect(learnFoot(5, 6, true)).toBe('done');
    expect(learnFoot(5, 6, false)).toBe('join');
  });
});

describe('learnPage', () => {
  it('rounds a resting scroll to the nearest panel', () => {
    expect(learnPage(0, 390, 6)).toBe(0);
    expect(learnPage(390, 390, 6)).toBe(1);
    expect(learnPage(800, 390, 6)).toBe(2);
  });

  it('stays between the first panel and the last', () => {
    expect(learnPage(-40, 390, 6)).toBe(0);
    expect(learnPage(390 * 9, 390, 6)).toBe(5);
  });

  it('is the first panel before the pager has a width', () => {
    expect(learnPage(200, 0, 6)).toBe(0);
  });
});

describe('learnShotSizes', () => {
  const portrait = { width: 560, height: 804 };
  const landscape = { width: 760, height: 371 };

  it('draws a portrait shot as tall as the frame, keeping its shape', () => {
    expect(learnShotSizes([portrait], { width: 302, height: 360 }, 12, 340)).toEqual([{ width: 251, height: 360 }]);
  });

  it('narrows a portrait shot to the width when the frame is short of it', () => {
    expect(learnShotSizes([portrait], { width: 200, height: 360 }, 12, 340)).toEqual([{ width: 200, height: 287 }]);
  });

  it('draws a landscape shot no wider than the widest it is allowed', () => {
    expect(learnShotSizes([landscape], { width: 488, height: 360 }, 12, 340)).toEqual([{ width: 340, height: 166 }]);
  });

  it('shares the height between stacked shots, less the gap', () => {
    const [top, bottom] = learnShotSizes([landscape, landscape], { width: 302, height: 200 }, 12, 340);
    expect(top).toEqual(bottom);
    expect(top.height).toBe(94);
    expect(top.width).toBe(193);
  });

  it('is nothing at all in a frame with no room', () => {
    expect(learnShotSizes([portrait], { width: 0, height: -20 }, 12, 340)).toEqual([{ width: 0, height: 0 }]);
    expect(learnShotSizes([], { width: 300, height: 300 }, 12, 340)).toEqual([]);
  });
});
