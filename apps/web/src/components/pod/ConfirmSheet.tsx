import type { ReactNode } from 'react';

import { Button, Sheet } from '../../ui';

export interface ConfirmSheetProps {
  open: boolean;
  /** What is about to happen, as a question: "Remove Jess?" */
  title: ReactNode;
  /** The words on the button that goes ahead. */
  confirm: string;
  onConfirm: () => void;
  onClose: () => void;
  /** The action is under way: both buttons wait. */
  busy?: boolean;
  /** Whether going back closes it. Off when it sits on another sheet, which back closes instead. Default true. */
  closeOnBack?: boolean;
}

/** A sheet that asks before something that cannot be undone. */
export function ConfirmSheet({ open, title, confirm, onConfirm, onClose, busy, closeOnBack }: ConfirmSheetProps) {
  return (
    <Sheet open={open} onClose={onClose} title={title} closeOnBack={closeOnBack}>
      <div className="home-confirm">
        <Button variant="danger" block disabled={busy} onClick={onConfirm}>
          {confirm}
        </Button>
        <Button variant="ghost" block disabled={busy} onClick={onClose} data-autofocus>
          Cancel
        </Button>
      </div>
    </Sheet>
  );
}
