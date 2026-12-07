import type { ReactNode } from 'react';

import { routes } from '../../routes';
import { Button, EmptyState, type IconName } from '../../ui';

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
