import { identityColors, type Rarity } from '@podpal/core';
import { manaSymbols, manaViewBox } from '@podpal/tokens/mana';
import type { CSSProperties } from 'react';

import { manaColorNames, type ManaColors } from './helpers';
import { cx } from './internal/cx';

export interface GemProps {
  rarity: Rarity;
  /** Edge length in px. Default 9. */
  size?: number;
  className?: string;
}

/** The rarity gem: mythic for 1st, rare for 2nd, uncommon for 3rd, common for the rest. */
export function Gem({ rarity, size, className }: GemProps) {
  const style = size ? ({ '--pp-gem-size': `${size}px` } as CSSProperties) : undefined;
  return <span className={cx('pp-gem', `pp-gem--${rarity}`, className)} style={style} aria-hidden="true" />;
}

export interface IdentityBarProps {
  colors: ManaColors;
  /** No gaps and square ends: along the bottom edge of art. */
  flush?: boolean;
  className?: string;
}

/** A deck's colours as a thin bar, in W U B R G order. A colourless deck gets one grey segment. */
export function IdentityBar({ colors, flush, className }: IdentityBarProps) {
  return (
    <span className={cx('pp-identity', flush && 'pp-identity--flush', className)} role="img" aria-label={manaColorNames(colors)}>
      {identityColors(colors).map((color) => (
        <i key={color} className={`pp-mana-${color.toLowerCase()}`} />
      ))}
    </span>
  );
}

export interface ManaPipsProps {
  colors: ManaColors;
  /** Width and height of each symbol in px. Default 15. */
  size?: number;
  className?: string;
}

/** A deck's colours as mana symbols. */
export function ManaPips({ colors, size, className }: ManaPipsProps) {
  const style = size ? ({ '--pp-pip-size': `${size}px` } as CSSProperties) : undefined;
  return (
    <span className={cx('pp-pips', className)} style={style} role="img" aria-label={manaColorNames(colors)}>
      {identityColors(colors).map((color) => (
        <svg key={color} viewBox={manaViewBox} aria-hidden="true">
          {manaSymbols[color].map(([Tag, attrs], index) => (
            <Tag key={index} {...attrs} />
          ))}
        </svg>
      ))}
    </span>
  );
}
