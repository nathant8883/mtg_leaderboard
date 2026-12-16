import { describe, expect, it } from 'vitest';
import {
  ELO_TIER_PERCENTILES,
  TIERS,
  WIN_RATE_TIER_THRESHOLDS,
  getEloTier,
  getWinRateTier,
  ordinal,
  rarityForPlace,
  rarityForTier,
  type TierLetter,
} from '../src';

describe('rarityForPlace', () => {
  it('1st mythic, 2nd rare, 3rd uncommon, everyone else common', () => {
    expect(rarityForPlace(1)).toBe('mythic');
    expect(rarityForPlace(2)).toBe('rare');
    expect(rarityForPlace(3)).toBe('uncommon');
    expect(rarityForPlace(4)).toBe('common');
    expect(rarityForPlace(6)).toBe('common');
  });

  it('is common for anything that is not a podium place', () => {
    expect(rarityForPlace(0)).toBe('common');
    expect(rarityForPlace(-1)).toBe('common');
    expect(rarityForPlace(1.5)).toBe('common');
    expect(rarityForPlace(NaN)).toBe('common');
    expect(rarityForPlace(null)).toBe('common');
    expect(rarityForPlace(undefined)).toBe('common');
  });
});

describe('rarityForTier', () => {
  it('S mythic, A rare, B uncommon, C and D common', () => {
    expect(rarityForTier('S')).toBe('mythic');
    expect(rarityForTier('A')).toBe('rare');
    expect(rarityForTier('B')).toBe('uncommon');
    expect(rarityForTier('C')).toBe('common');
    expect(rarityForTier('D')).toBe('common');
  });

  it('is common for a letter that is not a tier', () => {
    expect(rarityForTier('F' as TierLetter)).toBe('common');
  });

  it('agrees with the rarity on each tier', () => {
    for (const letter of Object.keys(TIERS) as TierLetter[]) {
      expect(TIERS[letter].rarity).toBe(rarityForTier(letter));
    }
  });
});

describe('ordinal', () => {
  it('names the places the app shows', () => {
    expect([1, 2, 3, 4, 5, 6].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '5th', '6th']);
  });

  it('handles the teens and beyond', () => {
    expect([10, 11, 12, 13, 14].map(ordinal)).toEqual(['10th', '11th', '12th', '13th', '14th']);
    expect([20, 21, 22, 23, 24].map(ordinal)).toEqual(['20th', '21st', '22nd', '23rd', '24th']);
    expect([100, 101, 111, 112, 113, 122].map(ordinal)).toEqual(['100th', '101st', '111th', '112th', '113th', '122nd']);
    expect(ordinal(0)).toBe('0th');
  });

  it('drops any fraction', () => {
    expect(ordinal(2.9)).toBe('2nd');
  });
});

describe('tiers keep what web and mobile read today', () => {
  it('every tier still has its letter, icon and colours', () => {
    expect(Object.keys(TIERS)).toEqual(['S', 'A', 'B', 'C', 'D']);
    expect(TIERS.S).toMatchObject({ letter: 'S', icon: '🏆', color: '#FFD700', colorLight: '#FFA500' });
    expect(TIERS.A).toMatchObject({ letter: 'A', icon: '⭐', color: '#33D9B2', colorLight: '#00C9A7' });
    expect(TIERS.B).toMatchObject({ letter: 'B', icon: '💎', color: '#4FACFE', colorLight: '#00F2FE' });
    expect(TIERS.C).toMatchObject({ letter: 'C', icon: '🔵', color: '#FFA500', colorLight: '#FF8C00' });
    expect(TIERS.D).toMatchObject({ letter: 'D', icon: '📉', color: '#FF6B6B', colorLight: '#FF5252' });
  });

  it('thresholds and tier maths', () => {
    expect(WIN_RATE_TIER_THRESHOLDS).toEqual({ S: 0.35, A: 0.28, B: 0.22, C: 0.15 });
    expect(ELO_TIER_PERCENTILES).toEqual({ S: 0.25, A: 0.5, B: 0.75 });
    expect([0.4, 35, 0.3, 0.25, 0.18, 0.1].map(getWinRateTier)).toEqual(['S', 'S', 'A', 'B', 'C', 'D']);
    const elos = [1100, 1050, 1000, 950];
    expect(elos.map((elo) => getEloTier(elo, elos))).toEqual(['S', 'A', 'B', 'D']);
    expect(getEloTier(undefined, elos)).toBe('D');
  });

  it('win-rate tier to rarity, end to end', () => {
    expect(rarityForTier(getWinRateTier(0.4))).toBe('mythic');
    expect(rarityForTier(getWinRateTier(0.3))).toBe('rare');
    expect(rarityForTier(getWinRateTier(0.25))).toBe('uncommon');
    expect(rarityForTier(getWinRateTier(0.1))).toBe('common');
  });
});
