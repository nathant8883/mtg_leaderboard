import type { HTMLAttributes, ReactNode } from 'react';

import { cx } from './internal/cx';

export interface ToastProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
  /** What happened: "Game saved". */
  message: ReactNode;
  /** One word for the way back: "Undo". */
  actionLabel?: string;
  onAction?: () => void;
}

/** The toast's look. `showToast` puts one on screen. */
export function Toast({ message, actionLabel, onAction, className, ...rest }: ToastProps) {
  const hasAction = Boolean(actionLabel && onAction);
  return (
    <div className={cx('pp-toast', hasAction && 'pp-toast--action', className)} role="status" {...rest}>
      <span>{message}</span>
      {hasAction ? (
        <button type="button" className="pp-toast__action" onClick={onAction}>
          {actionLabel}
        </button>
      ) : null}
    </div>
  );
}
