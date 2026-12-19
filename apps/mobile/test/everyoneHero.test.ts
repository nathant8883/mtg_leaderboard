import { describe, expect, it } from 'vitest';

import { askInviteFocus, fanCards, inviteCodeReady, takeInviteFocus } from '@/features/everyone/hero';

const tile = (imageUrl: string | null) => ({ imageUrl });

describe('fanCards', () => {
  it('fans the top four commanders evenly about the middle', () => {
    expect(fanCards([tile('a'), tile('b'), tile('c'), tile('d'), tile('e')])).toEqual([
      { src: 'a', angle: -27 },
      { src: 'b', angle: -9 },
      { src: 'c', angle: 9 },
      { src: 'd', angle: 27 },
    ]);
  });

  it('skips commanders without art, and still takes four when there are', () => {
    expect(fanCards([tile(null), tile('a'), tile('b'), tile(null), tile('c'), tile('d'), tile('e')]).map((card) => card.src)).toEqual(['a', 'b', 'c', 'd']);
  });

  it('draws fewer cards with fewer commanders, one alone upright', () => {
    expect(fanCards([tile('a'), tile('b'), tile('c')]).map((card) => card.angle)).toEqual([-18, 0, 18]);
    expect(fanCards([tile('a'), tile('b')]).map((card) => card.angle)).toEqual([-9, 9]);
    expect(fanCards([tile('a')])).toEqual([{ src: 'a', angle: 0 }]);
  });

  it('leaves the wizard alone with no art at all', () => {
    expect(fanCards([])).toEqual([]);
    expect(fanCards([tile(null), tile(null)])).toEqual([]);
  });
});

describe('inviteCodeReady', () => {
  it('is ready with all six characters, hyphen or not', () => {
    expect(inviteCodeReady('KTR-492')).toBe(true);
    expect(inviteCodeReady('ktr492')).toBe(true);
  });

  it('is not ready with fewer', () => {
    expect(inviteCodeReady('')).toBe(false);
    expect(inviteCodeReady('KTR-49')).toBe(false);
  });
});

describe('invite focus', () => {
  it('is taken once per ask', () => {
    expect(takeInviteFocus()).toBe(false);
    askInviteFocus();
    expect(takeInviteFocus()).toBe(true);
    expect(takeInviteFocus()).toBe(false);
  });
});
