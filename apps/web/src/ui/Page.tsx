import type { HTMLAttributes, ReactNode } from 'react';

import { IconButton } from './Button';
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
