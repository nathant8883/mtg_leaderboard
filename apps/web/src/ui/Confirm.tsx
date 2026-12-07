import type { ReactNode } from 'react';

import { Button, type ButtonVariant } from './Button';
import { Sheet, SheetActions } from './Sheet';

export interface ConfirmSheetProps {
  open: boolean;
  /** What is about to happen, as a question: "Delete Ninja Tax?" */
  title: ReactNode;
  /** The word on the button that goes ahead: "Delete". */
  action: string;
  /** The word on the button that does not. Default "Cancel". */
  cancel?: string;
  /** The look of the button that goes ahead. Default `danger`. */
  variant?: ButtonVariant;
  onConfirm: () => void;
  /** Called on Cancel, a tap outside, Escape and back. Set `open` false in it. */
  onClose: () => void;
  /** The action is under way: both buttons wait. */
  busy?: boolean;
  /** As `Sheet`'s. Default true. */
  closeOnBack?: boolean;
}

/** A sheet that asks before something that cannot be taken back: the question, Cancel and the action. */
export function ConfirmSheet({ open, title, action, cancel = 'Cancel', variant = 'danger', onConfirm, onClose, busy, closeOnBack }: ConfirmSheetProps) {
  return (
    <Sheet open={open} onClose={onClose} title={title} closeOnBack={closeOnBack}>
      <SheetActions>
        <Button variant="secondary" disabled={busy} onClick={onClose} data-autofocus>
          {cancel}
        </Button>
        <Button variant={variant} disabled={busy} onClick={onConfirm}>
          {action}
        </Button>
      </SheetActions>
    </Sheet>
  );
}
