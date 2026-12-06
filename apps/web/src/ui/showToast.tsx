import type { ReactNode } from 'react';
import hotToast from 'react-hot-toast';

import { Toast } from './Toast';

export interface ShowToastOptions {
  actionLabel?: string;
  /** Called when the action is pressed; the toast then goes away. */
  onAction?: () => void;
  /** How long it stays, in ms. Default: the toaster's own. */
  duration?: number;
  /** A toast with the same id replaces the one on screen. */
  id?: string;
}

/** Shows a toast through the app's toaster. Returns its id, for `dismissToast`. */
export function showToast(message: ReactNode, { actionLabel, onAction, duration, id }: ShowToastOptions = {}): string {
  return hotToast.custom(
    (shown) => (
      <Toast
        message={message}
        actionLabel={actionLabel}
        onAction={
          onAction
            ? () => {
                onAction();
                hotToast.dismiss(shown.id);
              }
            : undefined
        }
        style={{
          opacity: shown.visible ? 1 : 0,
          transition: 'opacity var(--motion-quick)',
          // Clear of the tab bar
          marginBottom: 'var(--pp-tabbar-height)',
        }}
      />
    ),
    { duration, id, position: 'bottom-center' },
  );
}

export function dismissToast(id?: string): void {
  hotToast.dismiss(id);
}
