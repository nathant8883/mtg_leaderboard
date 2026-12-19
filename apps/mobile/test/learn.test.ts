import { describe, expect, it } from 'vitest';

import { learnArt, learnFoot, learnPage } from '@/features/learn/learnLogic';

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

describe('learnArt', () => {
  it('takes art in turn from where it is asked to start, round again when it runs out', () => {
    expect(learnArt(['a', 'b', 'c'], 4)).toEqual(['a', 'b', 'c', 'a']);
    expect(learnArt(['a', 'b', 'c'], 2, 1)).toEqual(['b', 'c']);
    expect(learnArt(['a', 'b', 'c'], 3, 4)).toEqual(['b', 'c', 'a']);
  });

  it('is plain seats with no art', () => {
    expect(learnArt([], 3)).toEqual([null, null, null]);
  });
});
