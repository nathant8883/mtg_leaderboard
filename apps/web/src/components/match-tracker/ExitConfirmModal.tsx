import { Button, Sheet, SheetActions } from '../../ui';

interface ExitConfirmModalProps {
  isOpen: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

/** Leaving a game in progress asks first. */
function ExitConfirmModal({ isOpen, onCancel, onConfirm }: ExitConfirmModalProps) {
  return (
    <Sheet open={isOpen} onClose={onCancel} title="Exit game?">
      <SheetActions>
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button variant="danger" onClick={onConfirm}>
          Exit game
        </Button>
      </SheetActions>
    </Sheet>
  );
}

export default ExitConfirmModal;
