import type { ReactNode } from 'react';

import { routes } from '../../routes';
import { Button, EmptyState, type IconName } from '../../ui';

/** A request under way. */
export function Loading() {
  return (
    <div className="grid place-items-center py-10">
      <span className="pp-spinner" role="status" aria-label="Loading" />
    </div>
  );
}

/** A request that failed with nothing to show from before: not the same as having nothing. */
export function LoadFailed({ onRetry, className }: { onRetry: () => void; className?: string }) {
  return (
    <EmptyState title="Couldn't load" className={className}>
      <Button size="s" onClick={onRetry}>
        Try again
      </Button>
    </EmptyState>
  );
}

/** Nothing to count yet: the way to a game. */
export function NoGames({ icon = 'd20', title = 'No games yet', className }: { icon?: IconName; title?: ReactNode; className?: string }) {
  return (
    <EmptyState icon={icon} title={title} className={className}>
      <Button size="s" to={routes.matchTracker()}>
        New game
      </Button>
    </EmptyState>
  );
}
