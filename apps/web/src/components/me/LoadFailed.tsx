import { Button, EmptyState } from '../../ui';

interface LoadFailedProps {
  /** Asks again. */
  onRetry: () => void;
  className?: string;
}

/** What a list shows when its request failed and it has nothing from before: not the same as having nothing. */
export function LoadFailed({ onRetry, className }: LoadFailedProps) {
  return (
    <EmptyState title="Couldn't load" className={className}>
      <Button size="s" onClick={onRetry}>
        Try again
      </Button>
    </EmptyState>
  );
}
