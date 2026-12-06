import type { Rarity } from '@podpal/core';
import type { HTMLAttributes, ReactNode } from 'react';

import { Icon, type IconName } from './Icon';
import { cx } from './internal/cx';
import { Pressable, type PressTarget } from './internal/Pressable';
import type { ManaColors } from './helpers';
import { Gem, ManaPips } from './Mana';

export interface ChipProps extends PressTarget, Omit<HTMLAttributes<HTMLElement>, 'onClick'> {
  /** `accent` is the orange tint, for a title like Kingmaker. */
  variant?: 'default' | 'accent';
  /** The chosen one of a set of filter chips. On a button it is also announced as pressed. */
  on?: boolean;
  /** Icon before the words. */
  icon?: IconName;
  /** Icon after the words, such as the chevron on a season picker. */
  iconAfter?: IconName;
  /** A rarity gem before the words. */
  gem?: Rarity;
  /** Mana symbols before the words. */
  pips?: ManaColors;
  children?: ReactNode;
}

/** A small label: a filter, a title, a tier, a picker. A button when it has `onClick`. */
export function Chip({ variant = 'default', on, icon, iconAfter, gem, pips, className, children, ...rest }: ChipProps) {
  const pressed = on !== undefined && rest.onClick && rest.to == null && rest.href == null ? on : undefined;
  return (
    <Pressable
      as="span"
      aria-pressed={pressed}
      className={cx('pp-chip', on ? 'pp-chip--on' : variant === 'accent' && 'pp-chip--accent', className)}
      {...rest}
    >
      {icon ? <Icon name={icon} size={14} /> : null}
      {gem ? <Gem rarity={gem} /> : null}
      {pips ? <ManaPips colors={pips} /> : null}
      {children}
      {iconAfter ? <Icon name={iconAfter} size={14} /> : null}
    </Pressable>
  );
}

export interface PlaceChipProps {
  /** 1 is first. */
  place: number;
  /** The gem's colour. Default: by place. */
  rarity?: Rarity;
  className?: string;
}

const PLACE_RARITY: Record<number, Rarity> = { 1: 'mythic', 2: 'rare', 3: 'uncommon' };

/** A place on commander art: the rarity gem and the number. Stays dark in both themes. */
export function PlaceChip({ place, rarity, className }: PlaceChipProps) {
  return (
    <span className={cx('pp-ranktag', className)} data-theme="night">
      <Gem rarity={rarity ?? PLACE_RARITY[place] ?? 'common'} />
      {place}
    </span>
  );
}
