import { buildHomePulse, type HomeStanding, type HomeStats } from '@podpal/core';
import { useMemo } from 'react';

import { PulseStrip } from '../../ui';

export interface HomePulseProps {
  stats: HomeStats | null;
  /** The player leaderboard: the balance card's bars are its wins. */
  standings: readonly HomeStanding[];
  className?: string;
}

/** The stats strip: the pod at a glance, a titled card at a time. Nothing when there is nothing to say. */
export function HomePulse({ stats, standings, className }: HomePulseProps) {
  const cards = useMemo(() => buildHomePulse(stats, standings), [stats, standings]);
  if (cards.length === 0) return null;
  return <PulseStrip className={className} label="Pod stats" cards={cards} />;
}
