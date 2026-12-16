import type { Rarity } from './rarity';

export type TierLetter = 'S' | 'A' | 'B' | 'C' | 'D';

/** Platform-neutral tier data; web adds Tailwind class strings on top */
export interface TierInfo {
  letter: TierLetter;
  icon: string;
  color: string;
  colorLight: string;
  /** v2: the tier's rarity colour (S mythic, A rare, B uncommon, C and D common), in place of icon and color */
  rarity: Rarity;
}

export const TIERS: Record<TierLetter, TierInfo> = {
  S: { letter: 'S', icon: '🏆', color: '#FFD700', colorLight: '#FFA500', rarity: 'mythic' },
  A: { letter: 'A', icon: '⭐', color: '#33D9B2', colorLight: '#00C9A7', rarity: 'rare' },
  B: { letter: 'B', icon: '💎', color: '#4FACFE', colorLight: '#00F2FE', rarity: 'uncommon' },
  C: { letter: 'C', icon: '🔵', color: '#FFA500', colorLight: '#FF8C00', rarity: 'common' },
  D: { letter: 'D', icon: '📉', color: '#FF6B6B', colorLight: '#FF5252', rarity: 'common' },
};

/**
 * Minimum deck win rate (as a decimal) for each tier. Calibrated for 4-player
 * commander (25% baseline). Anything below C is D.
 */
export const WIN_RATE_TIER_THRESHOLDS = {
  S: 0.35, // 35%+ (too strong)
  A: 0.28, // 28-35% (above baseline)
  B: 0.22, // 22-28% (balanced)
  C: 0.15, // 15-22% (below baseline)
} as const;

/** Each win-rate tier's band, as its row says it: "28–35%" */
export const WIN_RATE_TIER_BANDS: Record<TierLetter, string> = {
  S: '35%+',
  A: '28–35%',
  B: '22–28%',
  C: '15–22%',
  D: '0–15%',
};

/** Games a deck plays before it has a win-rate tier */
export const WIN_RATE_TIER_MIN_GAMES = 5;

/** Upper percentile bound (exclusive) of each player Elo tier; the rest is D */
export const ELO_TIER_PERCENTILES = {
  S: 0.25, // Top 25%
  A: 0.5,  // 25-50%
  B: 0.75, // 50-75%
} as const;

/**
 * Calculate tier based on win rate thresholds (for decks)
 * @param winRate - Win rate as decimal (0-1) or percentage (0-100)
 */
export function getWinRateTier(winRate: number): TierLetter {
  const rate = winRate > 1 ? winRate / 100 : winRate;

  if (rate >= WIN_RATE_TIER_THRESHOLDS.S) return 'S';
  if (rate >= WIN_RATE_TIER_THRESHOLDS.A) return 'A';
  if (rate >= WIN_RATE_TIER_THRESHOLDS.B) return 'B';
  if (rate >= WIN_RATE_TIER_THRESHOLDS.C) return 'C';
  return 'D'; // Below 15% (underperforming)
}

/**
 * Calculate tier based on Elo percentile (for players)
 * @param elo - Player's Elo rating
 * @param rankedElos - Array of all ranked player Elos (for percentile calculation)
 */
export function getEloTier(
  elo: number | undefined,
  rankedElos: number[]
): TierLetter {
  if (!elo || rankedElos.length === 0) {
    return 'D';
  }

  // Sort descending if not already
  const sortedElos = [...rankedElos].sort((a, b) => b - a);

  // Find position (handle ties by finding first occurrence)
  const position = sortedElos.findIndex((e) => e <= elo);
  const percentile = position === -1 ? 1 : position / sortedElos.length;

  if (percentile < ELO_TIER_PERCENTILES.S) return 'S';
  if (percentile < ELO_TIER_PERCENTILES.A) return 'A';
  if (percentile < ELO_TIER_PERCENTILES.B) return 'B';
  return 'D';
}
