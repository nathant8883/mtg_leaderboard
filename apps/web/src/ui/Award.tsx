import type { Rarity } from '@podpal/core';
import type { HTMLAttributes, ReactNode } from 'react';

import { Icon, type IconName } from './Icon';
import { FillImage } from './internal/art';
import { cx } from './internal/cx';
import { useImage } from './internal/useImage';
import { Pressable, type PressTarget } from './internal/Pressable';

export type CoinTone = Rarity | 'peak' | 'plain';

export interface AwardCoinProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'children'> {
  /** The ring: `mythic` 1st, `rare` 2nd, `uncommon` 3rd, `peak` for peak Elo, `plain` for none. */
  tone?: CoinTone;
  /** A placing, 1 to 3: sets the ring when `tone` is not given. */
  place?: number | null;
  /** A picture that fills the coin: a deck's commander art, an event's own picture. */
  art?: string | null;
  /** A glyph on the face: the crown for a champion, the bolt for peak Elo. */
  icon?: IconName;
  /** `card` is the card-shaped coin of a deck placing. */
  shape?: 'coin' | 'card';
  /** The season on the ribbon under the coin: "S1". */
  tag?: ReactNode;
  /** From the Founder's Season: a star on the ribbon in place of a season. */
  founder?: boolean;
  /** The medal at the corner: an event placing. */
  medal?: ReactNode;
  /** `m` is the shelf's 60; `l` is the 104 at the head of the badge sheet. */
  size?: 'm' | 'l';
  /** A numeral on the face, when there is no icon or art: "2". */
  children?: ReactNode;
}

const PLACE_TONE: Record<number, CoinTone> = { 1: 'mythic', 2: 'rare', 3: 'uncommon' };

/** The coin of a badge: a ringed disc (or card) with a numeral, glyph or art, a tag or a medal. */
export function AwardCoin({ tone, place, art, icon, shape = 'coin', tag, founder = false, medal, size = 'm', className, children, ...rest }: AwardCoinProps) {
  const image = useImage(art);
  const resolved = tone ?? (place != null ? PLACE_TONE[place] : undefined) ?? 'plain';
  const large = size === 'l';
  return (
    <span
      className={cx('pp-coin', resolved !== 'plain' && `pp-coin--${resolved}`, shape === 'card' && 'pp-coin--card', large && 'pp-coin--l', className)}
      {...rest}
    >
      {image.shown && art ? (
        <FillImage src={art} onError={image.onError} />
      ) : (
        <span className="pp-coin__face">{icon ? <Icon name={icon} size={large ? 44 : 26} /> : children}</span>
      )}
      {founder ? (
        <span className="pp-coin__tag" role="img" aria-label="Founder's Season">
          <Icon name="star" size={large ? 13 : 10} />
        </span>
      ) : tag != null ? (
        <span className="pp-coin__tag">{tag}</span>
      ) : null}
      {medal != null ? (
        <span className="pp-coin__medal" data-theme="night">
          {medal}
        </span>
      ) : null}
    </span>
  );
}

export interface AwardProps extends PressTarget, Omit<HTMLAttributes<HTMLElement>, 'onClick' | 'title'> {
  /** The coin: everything `AwardCoin` takes. */
  coin: AwardCoinProps;
  /** "2nd place", "Peak Elo", "Top deck". */
  title: ReactNode;
  /** "Season 1", "1042", the deck's or event's name. */
  sub?: ReactNode;
}

/** A badge on the shelf: its coin, its title and one line under it. A button with `onClick`. */
export function Award({ coin, title, sub, className, ...rest }: AwardProps) {
  return (
    <Pressable className={cx('pp-award', className)} {...rest}>
      <AwardCoin {...coin} />
      <span className="pp-award__title">{title}</span>
      {sub != null ? <span className="pp-award__sub">{sub}</span> : null}
    </Pressable>
  );
}

export interface BadgeShelfProps extends HTMLAttributes<HTMLDivElement> {
  /** Stretches past the page gutter so badges slide off the screen edge. Default true. */
  bleed?: boolean;
}

/** Badges in one row that scrolls sideways. */
export function BadgeShelf({ bleed = true, className, ...rest }: BadgeShelfProps) {
  return <div className={cx('pp-rail', 'pp-awards', bleed && 'pp-rail--bleed', className)} {...rest} />;
}
