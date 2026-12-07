import { rarityForPlace } from '@podpal/core';
import type { HTMLAttributes, ReactNode } from 'react';

import { Icon } from './Icon';
import { cx } from './internal/cx';
import { Pressable, type PressTarget } from './internal/Pressable';

export interface GroupProps extends HTMLAttributes<HTMLDivElement> {
  /** Square top corners: sits flush under a podium. */
  attached?: boolean;
}

/** A plain list container: rows inside it are divided by hairlines. */
export function Group({ attached, className, ...rest }: GroupProps) {
  return <div className={cx('pp-group', attached && 'pp-group--attached', className)} {...rest} />;
}

export interface RankProps {
  /** 1 is first. */
  place: number | string;
  /**
   * `rank` is the small standings number, in the rarity colour for 1 to 3.
   * `place` is the larger numeral on a game's finishing order, first in the accent.
   */
  variant?: 'rank' | 'place';
  className?: string;
}

/** The number at the head of a standings row. */
export function Rank({ place, variant = 'rank', className }: RankProps) {
  const n = Number(place);
  const rarity = rarityForPlace(n);
  return (
    <span
      className={cx(
        'pp-rank',
        variant === 'place' ? 'pp-rank--place' : rarity !== 'common' && `pp-rank--${rarity}`,
        variant === 'place' && n === 1 && 'pp-rank--first',
        className,
      )}
    >
      {place}
    </span>
  );
}

export interface EloDeltaProps {
  /** The change. Positive is a gain. Nothing is drawn for null. */
  value: number | null | undefined;
  className?: string;
}

/** A signed change in the gain or loss colour: +15, −8. */
export function EloDelta({ value, className }: EloDeltaProps) {
  if (value == null || !Number.isFinite(value)) return null;
  const rounded = Math.round(value);
  const text = rounded > 0 ? `+${rounded}` : rounded < 0 ? `−${Math.abs(rounded)}` : '0';
  return <span className={cx('pp-delta', rounded > 0 && 'pp-delta--gain', rounded < 0 && 'pp-delta--loss', className)}>{text}</span>;
}

export interface EloProps {
  /** The rating, or any trailing figure such as event points. */
  value: number | string;
  /** The change under it. */
  delta?: number | null;
  /** `l` 22 (standings), `m` 19 (a game's seats), `s` 17 (under the podium). Any other size: `className="[--pp-elo-size:20px]"`. */
  size?: 'l' | 'm' | 's';
  className?: string;
}

/** A rating in condensed numerals, with its change underneath. For the end of a row. */
export function Elo({ value, delta, size = 'l', className }: EloProps) {
  return (
    <span className={cx('pp-row__trail', className)}>
      <span className={cx('pp-elo', size !== 'l' && `pp-elo--${size}`)}>{typeof value === 'number' ? Math.round(value) : value}</span>
      <EloDelta value={delta} />
    </span>
  );
}

export interface RowProps extends PressTarget, Omit<HTMLAttributes<HTMLElement>, 'onClick' | 'title'> {
  /** A standings number before everything else. */
  rank?: number | string;
  /** See `Rank`. */
  rankVariant?: 'rank' | 'place';
  /** An avatar, an art thumb or an icon. */
  leading?: ReactNode;
  /** The name. */
  title?: ReactNode;
  /** The line under the name. */
  sub?: ReactNode;
  /** A lighter name, for settings rows. */
  plain?: boolean;
  /** The name is a card's: set in the display face. */
  card?: boolean;
  /** At the end: an `Elo`, pips, a caption. */
  trailing?: ReactNode;
  /** A quiet value at the end, before the chevron. */
  value?: ReactNode;
  /** A chevron at the end: the row opens something. */
  chevron?: boolean;
  /** No side padding and a hairline the full width: a row straight on the canvas or in a sheet. */
  flush?: boolean;
  /** The sub line may run to more than one line; everything else sits at the top of the row. */
  wrap?: boolean;
  /**
   * Buttons at the end of a row that is not itself pressed: an edit button and a Delete. With
   * them the row is plain content, and `to`, `href` and `onClick` are ignored.
   */
  actions?: ReactNode;
  /** Replaces the name and sub line with your own content. */
  children?: ReactNode;
}

/** One line of a `Group`. A link with `to` or `href`, a button with `onClick`. */
export function Row({ rank, rankVariant, leading, title, sub, plain, card, trailing, value, chevron, flush, wrap, actions, className, children, ...rest }: RowProps) {
  // Buttons inside a link or a button are not allowed: a row with actions is never pressed itself
  const press: PressTarget = actions != null ? { to: undefined, href: undefined, onClick: undefined } : {};
  return (
    <Pressable className={cx('pp-row', flush && 'pp-row--flush', wrap && 'pp-row--wrap', className)} {...rest} {...press}>
      {rank != null ? <Rank place={rank} variant={rankVariant} /> : null}
      {leading}
      <span className="pp-row__body">
        {children ?? (
          <>
            {title != null ? <span className={cx('pp-row__name', plain && 'pp-row__name--plain', card && 'pp-row__name--card')}>{title}</span> : null}
            {sub != null ? <span className="pp-row__sub">{sub}</span> : null}
          </>
        )}
      </span>
      {trailing}
      {value != null ? <span className="pp-row__value">{value}</span> : null}
      {chevron ? <Icon name="next" size={18} className="pp-row__chevron" /> : null}
      {actions != null ? <span className="pp-row__actions">{actions}</span> : null}
    </Pressable>
  );
}

export interface SectionLink extends PressTarget {
  /** The link's words, such as "All 6". Without them it is a chevron. */
  label?: string;
  /** Names a chevron-only link for screen readers. Default: the section's title. */
  ariaLabel?: string;
}

export interface SectionHeadProps {
  title: ReactNode;
  /** Where the section's full list is. */
  link?: SectionLink;
  /** Anything else at the end of the line: a figure with its word, a date. */
  aside?: ReactNode;
  /** Heading level. Default h2. */
  as?: 'h2' | 'h3';
  className?: string;
}

/** A section's title with its link. */
export function SectionHead({ title, link, aside, as: Heading = 'h2', className }: SectionHeadProps) {
  let linkNode: ReactNode = null;
  if (link) {
    const { label, ariaLabel, ...press } = link;
    linkNode = (
      <Pressable
        as="button"
        className="pp-section-head__link"
        aria-label={label ? undefined : (ariaLabel ?? (typeof title === 'string' ? title : undefined))}
        {...press}
      >
        {label}
        {label ? null : <Icon name="next" size={18} />}
      </Pressable>
    );
  }
  return (
    <div className={cx('pp-section-head', className)}>
      <Heading className="pp-section-head__title">{title}</Heading>
      {aside != null ? <span className="pp-section-head__aside">{aside}</span> : null}
      {linkNode}
    </div>
  );
}

export interface SectionProps extends Omit<HTMLAttributes<HTMLElement>, 'title'> {
  /** With a title the section gets its head. */
  title?: ReactNode;
  link?: SectionLink;
  aside?: ReactNode;
}

/** A block of a page, spaced from the one above, with an optional head. */
export function Section({ title, link, aside, className, children, ...rest }: SectionProps) {
  return (
    <section className={cx('pp-section', className)} {...rest}>
      {title != null ? <SectionHead title={title} link={link} aside={aside} /> : null}
      {children}
    </section>
  );
}
