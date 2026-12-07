import { useCallback, useRef, useState, type ReactNode } from 'react';

import type { ButtonVariant } from './Button';
import { ConfirmSheet } from './Confirm';

export interface ConfirmOptions {
  /** The question: "Delete Ninja Tax?" */
  title: string;
  /** The word on the button that goes ahead: "Delete". */
  action: string;
  cancel?: string;
  variant?: ButtonVariant;
}

/**
 * `ConfirmSheet` as a question you can await. `confirm(…)` resolves true when the action is
 * pressed and false when the sheet is closed any other way. Draw `sheet` once in the page.
 */
export function useConfirm(): { confirm: (options: ConfirmOptions) => Promise<boolean>; sheet: ReactNode } {
  const [asking, setAsking] = useState<ConfirmOptions | null>(null);
  // What was asked last stays drawn while the sheet slides away
  const [shown, setShown] = useState<ConfirmOptions | null>(null);
  const answer = useRef<((value: boolean) => void) | null>(null);

  const settle = useCallback((value: boolean) => {
    answer.current?.(value);
    answer.current = null;
    setAsking(null);
  }, []);

  const confirm = useCallback((options: ConfirmOptions) => {
    // A second question while one is open answers the first with no
    answer.current?.(false);
    setAsking(options);
    setShown(options);
    return new Promise<boolean>((resolve) => {
      answer.current = resolve;
    });
  }, []);

  const sheet = (
    <ConfirmSheet
      open={asking != null}
      title={shown?.title}
      action={shown?.action ?? ''}
      cancel={shown?.cancel}
      variant={shown?.variant}
      onConfirm={() => settle(true)}
      onClose={() => settle(false)}
    />
  );

  return { confirm, sheet };
}
