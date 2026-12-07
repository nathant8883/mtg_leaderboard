import { initial, type Rarity } from '@podpal/core';
import type { CSSProperties, HTMLAttributes, ReactNode } from 'react';

import { FillImage } from './internal/art';
import { cx } from './internal/cx';
import { useImage } from './internal/useImage';

export type AvatarSize = 's' | 'm' | 'l' | number;

export interface AvatarProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'children'> {
  /** Whose face. Without a photo the ring shows this name's initial. */
  name: string | null | undefined;
  /** The photo: a custom avatar or the Google picture. Initials if it is missing or fails to load. */
  src?: string | null;
  /** `s` 28, `m` 40, `l` 72, or any size in px. */
  size?: AvatarSize;
  /** The signed-in player: an accent ring. */
  me?: boolean;
  /** A rarity ring, for the podium and placings. Wins over `me`. */
  ring?: Rarity | null;
  /** Hides the avatar from screen readers, for when the name is written beside it. */
  decorative?: boolean;
  /** Shown instead of the initial, such as an icon. */
  children?: ReactNode;
}

/** A person: their photo, or their initial in a ring. */
export function Avatar({ name, src, size = 'm', me, ring, decorative, className, style, children, ...rest }: AvatarProps) {
  const image = useImage(src);
  const free = typeof size === 'number';
  const sized: CSSProperties | undefined = free ? { ...style, ['--pp-avatar-size' as string]: `${size}px` } : style;

  return (
    <span
      className={cx('pp-avatar', !free && `pp-avatar--${size}`, ring ? `pp-avatar--${ring}` : me && 'pp-avatar--me', className)}
      style={sized}
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : (name ?? undefined)}
      aria-hidden={decorative ? true : undefined}
      {...rest}
    >
      {image.shown && src ? <FillImage src={src} onError={image.onError} /> : (children ?? initial(name))}
    </span>
  );
}

export interface AvatarStackPerson {
  name: string;
  src?: string | null;
  me?: boolean;
  /** List key. Default: the name. */
  key?: string;
}

export interface AvatarStackProps {
  people: readonly AvatarStackPerson[];
  /** Show this many faces; the rest are counted in "+N". */
  max?: number;
  /** People who are not in `people` but belong in the count. */
  more?: number;
  size?: AvatarSize;
  /** What the stack sits on, so the gap between faces matches it. */
  on?: 'surface' | 'canvas' | 'raised';
  className?: string;
}

/** Overlapping faces with a "+N" for the rest. */
export function AvatarStack({ people, max, more = 0, size = 's', on = 'surface', className }: AvatarStackProps) {
  const shown = max != null ? people.slice(0, Math.max(0, max)) : people;
  const rest = people.length - shown.length + more;
  const names = people.map((person) => person.name).join(', ');

  return (
    <span className={cx('pp-stack', on !== 'surface' && `pp-stack--${on}`, className)} role="img" aria-label={rest > 0 ? `${names} +${rest}` : names}>
      {shown.map((person, index) => (
        <Avatar key={person.key ?? `${person.name}-${index}`} name={person.name} src={person.src} me={person.me} size={size} decorative />
      ))}
      {rest > 0 ? <span className="pp-stack__more">+{rest}</span> : null}
    </span>
  );
}
