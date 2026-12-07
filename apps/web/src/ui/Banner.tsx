import type { HTMLAttributes, ReactNode } from 'react';

import { Button, IconButton } from './Button';
import { cx } from './internal/cx';

export interface BannerProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
  /** What the light before the words says: `warn` for trouble, `accent` for news, `neutral` for a state. */
  tone?: 'neutral' | 'warn' | 'accent';
  /** What is going on: "You're offline". */
  children: ReactNode;
  /** One thing to do about it: "Sync now". */
  actionLabel?: string;
  onAction?: () => void;
  /** Shows a close button that calls this. */
  onDismiss?: () => void;
}

/** A strip across the top of the app for the app's own state: offline, unsynced games, an update. */
export function Banner({ tone = 'neutral', actionLabel, onAction, onDismiss, className, children, ...rest }: BannerProps) {
  return (
    <div className={cx('pp-banner', `pp-banner--${tone}`, className)} role="status" {...rest}>
      <span className="pp-banner__light" aria-hidden="true" />
      <span className="pp-banner__text">{children}</span>
      {actionLabel && onAction ? (
        <Button size="s" variant="secondary" onClick={onAction}>
          {actionLabel}
        </Button>
      ) : null}
      {onDismiss ? <IconButton icon="close" label="Dismiss" variant="plain" size="s" onClick={onDismiss} /> : null}
    </div>
  );
}
