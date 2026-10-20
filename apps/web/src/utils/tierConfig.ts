import { TIERS, type TierInfo, type TierLetter } from '@podpal/core';

export { getWinRateTier, getEloTier } from '@podpal/core';
export type { TierLetter } from '@podpal/core';

export interface TierConfig extends TierInfo {
  cssClass: string;
  textClass: string;
  bgClass: string;
  borderClass: string;
}

export const TIER_CONFIG: Record<TierLetter, TierConfig> = {
  S: {
    ...TIERS.S,
    cssClass: 's-tier',
    textClass: 'text-[#FFD700]',
    bgClass: 'bg-[#FFD700]/20',
    borderClass: 'border-[#FFD700]/30',
  },
  A: {
    ...TIERS.A,
    cssClass: 'a-tier',
    textClass: 'text-[#33D9B2]',
    bgClass: 'bg-[#33D9B2]/20',
    borderClass: 'border-[#33D9B2]/30',
  },
  B: {
    ...TIERS.B,
    cssClass: 'b-tier',
    textClass: 'text-[#4FACFE]',
    bgClass: 'bg-[#4FACFE]/20',
    borderClass: 'border-[#4FACFE]/30',
  },
  C: {
    ...TIERS.C,
    cssClass: 'c-tier',
    textClass: 'text-[#FFA500]',
    bgClass: 'bg-[#FFA500]/20',
    borderClass: 'border-[#FFA500]/30',
  },
  D: {
    ...TIERS.D,
    cssClass: 'd-tier',
    textClass: 'text-[#FF6B6B]',
    bgClass: 'bg-[#FF6B6B]/20',
    borderClass: 'border-[#FF6B6B]/30',
  },
};

/**
 * Get full tier configuration for a tier letter
 */
export function getTierConfig(tier: TierLetter): TierConfig {
  return TIER_CONFIG[tier];
}
