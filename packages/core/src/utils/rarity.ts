import { TIERS, type TierLetter } from './tiers';

/**
 * Rank wears Magic's rarity colours: 1st mythic, 2nd rare, 3rd uncommon,
 * everyone else common. The colours themselves live in @podpal/tokens
 * (rarityMythic, rarityRare, rarityUncommon, rarityCommon).
 */
export type Rarity = 'mythic' | 'rare' | 'uncommon' | 'common';

/** Rarity for a finishing place: 1 mythic, 2 rare, 3 uncommon, anything else common */
export function rarityForPlace(place: number | null | undefined): Rarity {
  if (place === 1) return 'mythic';
  if (place === 2) return 'rare';
  if (place === 3) return 'uncommon';
  return 'common';
}

/** Rarity for a tier letter: S mythic, A rare, B uncommon, C and D common */
export function rarityForTier(tier: TierLetter): Rarity {
  return TIERS[tier]?.rarity ?? 'common';
}

/** "1st", "2nd", "3rd", "4th", "11th", "22nd" */
export function ordinal(n: number): string {
  const whole = Math.trunc(n);
  const lastTwo = Math.abs(whole) % 100;
  const last = lastTwo % 10;
  if (lastTwo >= 11 && lastTwo <= 13) return `${whole}th`;
  if (last === 1) return `${whole}st`;
  if (last === 2) return `${whole}nd`;
  if (last === 3) return `${whole}rd`;
  return `${whole}th`;
}
