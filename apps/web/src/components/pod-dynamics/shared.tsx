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

/**
 * A labelled bar a row: a win rate or a share, 0 to 100. The best of its block takes the accent,
 * unless the bar is drawn in its own colours (`fill`), when only its number brightens.
 */
export function BarRow({
  label,
  value,
  best = false,
  fill,
  wide = false,
  length = value,
}: {
  label: ReactNode;
  value: number;
  /** The bar's length, 0 to 100, where it is not the value itself. */
  length?: number;
  best?: boolean;
  /** The bar's own colours: one mana class, or several for a segment each. */
  fill?: string | readonly string[];
  /** A label column wide enough for a symbol and a longer name. */
  wide?: boolean;
}) {
  const fills = fill === undefined ? null : typeof fill === 'string' ? [fill] : fill;
  return (
    <div className={['stats-hbar', best && 'stats-hbar--best', wide && 'stats-hbar--wide', fills && 'stats-hbar--own'].filter(Boolean).join(' ')}>
      <span className="stats-hbar__label">{label}</span>
      <span className="stats-hbar__track" aria-hidden="true">
        {fills ? (
          <span className="stats-hbar__fill" style={{ width: `${length}%` }}>
            {fills.map((name, index) => (
              <i key={index} className={name} />
            ))}
          </span>
        ) : (
          <i style={{ width: `${length}%` }} />
        )}
      </span>
      <span className="stats-hbar__value">{value}%</span>
    </div>
  );
}
