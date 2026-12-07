import { rarityForTier } from '@podpal/core';

import { Chip, Gem } from '../ui';
import type { TierLetter } from '../utils/tierConfig';

export type TierBadgeSize = 'sm' | 'md' | 'lg';
export type TierBadgeVariant = 'badge' | 'compact' | 'pill' | 'icon-only';

export interface TierBadgeProps {
  tier: TierLetter;
  size?: TierBadgeSize;
  /** `badge` and `pill` are gem and letter; `compact` is the gem in a square; `icon-only` the gem alone. */
  variant?: TierBadgeVariant;
  showLetter?: boolean;
  showIcon?: boolean;
  className?: string;
}

const GEM = { sm: 8, md: 9, lg: 11 } as const;
const CHIP = { sm: 'h-6 px-2', md: '', lg: 'h-8 px-3' } as const;
const SQUARE = { sm: 'size-6', md: 'size-8', lg: 'size-10' } as const;

/** A tier in its rarity colour: S mythic, A rare, B uncommon, C and D common. */
export function TierBadge({ tier, size = 'md', variant = 'badge', showLetter = true, showIcon = true, className = '' }: TierBadgeProps) {
  const rarity = rarityForTier(tier);
  const label = `${tier} tier`;
  const gem = <Gem rarity={rarity} size={GEM[size]} />;

  if (variant === 'icon-only') {
    return (
      <span role="img" aria-label={label} className={className}>
        {gem}
      </span>
    );
  }

  if (variant === 'compact') {
    return (
      <Chip role="img" aria-label={label} className={`justify-center p-0 ${SQUARE[size]} ${className}`}>
        {showIcon ? gem : null}
      </Chip>
    );
  }

  const letter = variant === 'pill' || showLetter;
  return (
    <Chip role="img" aria-label={label} className={`font-bold text-text-primary ${CHIP[size]} ${className}`}>
      {showIcon ? gem : null}
      {letter ? tier : null}
    </Chip>
  );
}

export default TierBadge;
