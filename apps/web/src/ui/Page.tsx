import type { CSSProperties, HTMLAttributes, ReactNode } from 'react';

import { Button, IconButton } from './Button';
import { Icon, type IconName } from './Icon';
import { cx } from './internal/cx';

export interface TopBarProps extends Omit<HTMLAttributes<HTMLElement>, 'title'> {
  /** The page's title, as its h1. */
  title?: ReactNode;
  /** Shows a back button that calls this. */
  onBack?: () => void;
  /** Shows a back button that goes to this route. */
  backTo?: string;
  /** At the start instead of, or after, the back button and title: a season chip. */
  leading?: ReactNode;
  /** At the end: chips and `IconButton`s. */
  actions?: ReactNode;
}

/** The bar at the top of a page: back, title, actions. */
export function TopBar({ title, onBack, backTo, leading, actions, className, ...rest }: TopBarProps) {
  const hasBack = onBack != null || backTo != null;
  return (
    <header className={cx('pp-topbar', className)} {...rest}>
      <div className="pp-topbar__lead">
        {hasBack ? <IconButton icon="back" label="Back" to={backTo} onClick={onBack} /> : null}
        {title != null ? <h1 className="pp-topbar__title">{title}</h1> : null}
        {leading}
      </div>
      {actions ? <div className="pp-topbar__actions">{actions}</div> : null}
    </header>
  );
}

export interface SeasonLineProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
  /** The season's short name: "S1". */
  name: string;
  /** How far through the season, 0 to 1. */
  progress: number;
  /** What is left, with its unit: "26d". */
  left?: ReactNode;
  /** The small form under the pod's name in the home header. */
  compact?: boolean;
}

/** A season at a glance: its name, a track filled as far as today, and the days left. */
export function SeasonLine({ name, progress, left, compact, className, ...rest }: SeasonLineProps) {
  const percent = Math.round(Math.min(1, Math.max(0, Number.isFinite(progress) ? progress : 0)) * 100);
  return (
    <div className={cx('pp-season', compact && 'pp-season--compact', className)} {...rest}>
      <span className="pp-season__name">{name}</span>
      <span className="pp-season__track" role="progressbar" aria-label={name} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
        <i style={{ width: `${percent}%` }} />
      </span>
      {left != null ? <span>{left}</span> : null}
    </div>
  );
}

export interface EmptyStateProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  icon?: IconName;
  title: ReactNode;
  /** The way out: a small primary `Button`. */
  children?: ReactNode;
}

/** What a list shows when it has nothing: an icon, a title and one thing to do. */
export function EmptyState({ icon, title, className, children, ...rest }: EmptyStateProps) {
  return (
    <div className={cx('pp-empty', className)} {...rest}>
      {icon ? <Icon name={icon} size={32} className="pp-empty__icon" /> : null}
      <h3 className="pp-empty__title">{title}</h3>
      {children}
    </div>
  );
}

export interface SpinnerProps {
  /** `s` 18 (in an input, default), `m` 32 (a list or a panel on its way), or any px. */
  size?: 's' | 'm' | number;
  /** What is under way, for screen readers. Default "Loading". Pass `null` when words beside it already say so. */
  label?: string | null;
  className?: string;
}

/** A turning ring: something is under way. */
export function Spinner({ size = 's', label = 'Loading', className }: SpinnerProps) {
  const px = size === 's' ? undefined : size === 'm' ? 32 : size;
  const style = px != null ? ({ ['--pp-spinner-size' as string]: `${px}px` } as CSSProperties) : undefined;
  return <span className={cx('pp-spinner', className)} style={style} role={label ? 'status' : undefined} aria-label={label ?? undefined} />;
}

export interface LoadingProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
  /** The spinner's size. Default `s`. */
  size?: SpinnerProps['size'];
  /** For screen readers. Default "Loading". */
  label?: string;
}

/** A block that holds a list's place while it loads: the spinner in the middle. */
export function Loading({ size, label = 'Loading', className, ...rest }: LoadingProps) {
  return (
    <div className={cx('pp-loading', className)} role="status" aria-label={label} {...rest}>
      <Spinner size={size} label={null} />
    </div>
  );
}

export interface LoadFailedProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title' | 'children'> {
  /** Asks again. */
  onRetry: () => void;
  /** Default "Couldn't load". */
  title?: ReactNode;
}

/** What a list shows when its request failed and it has nothing from before: not the same as having nothing. */
export function LoadFailed({ onRetry, title = "Couldn't load", ...rest }: LoadFailedProps) {
  return (
    <EmptyState title={title} {...rest}>
      <Button size="s" onClick={onRetry}>
        Try again
      </Button>
    </EmptyState>
  );
}

export interface LiveDotProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'children'> {
  /** Its name for screen readers. Default "Live". Pass `null` when "Live" is written beside it. */
  label?: string | null;
  /** Breathes: for a screen that is watched, such as the event's live view. */
  beat?: boolean;
  /** Sits on art: a dark disc around it, so it shows over any picture. */
  onArt?: boolean;
}

/** The live mark: a game, pod or event being played right now. */
export function LiveDot({ label = 'Live', beat, onArt, className, ...rest }: LiveDotProps) {
  return (
    <span
      className={cx('pp-live', beat && 'pp-live--beat', onArt && 'pp-live--on-art', className)}
      role={label ? 'img' : undefined}
      aria-label={label ?? undefined}
      data-theme={onArt ? 'night' : undefined}
      {...rest}
    />
  );
}

export interface KnotProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'children'> {
  /** Width and height in px. Without it, size it with `className`. */
  size?: number;
  /** Names it for screen readers ("PodPal"). Without one it is decorative. */
  label?: string;
}

/** The PodPal knot. Drawn from the picture index.html carries, so it is there at first paint. */
export function Knot({ size, label, className, style, ...rest }: KnotProps) {
  return (
    <span
      className={cx('pp-knot', className)}
      style={size != null ? { width: size, height: size, ...style } : style}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      {...rest}
    />
  );
}
