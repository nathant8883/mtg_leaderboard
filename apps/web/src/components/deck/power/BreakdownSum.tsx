import { powerLandSum, type PowerBreakdown } from '@podpal/core';
import type { CSSProperties } from 'react';

import { useLandingTime, type LandingClock } from './landing';

interface BreakdownSumProps {
  sum: PowerBreakdown;
  clock: LandingClock;
  onExplain: (key: PowerBreakdown['startExplain'] | 'games' | 'composite') => void;
}

/** The power as a sum: where it started, plus what the games did, equals the power. */
export function BreakdownSum({ sum, clock, onExplain }: BreakdownSumProps) {
  const t = useLandingTime(clock);
  // Each piece rises in at its turn as the landing ends: the start, +, the games, =, the power
  const piece = (i: number): CSSProperties | undefined => {
    if (t == null) return undefined;
    const { opacity, y } = powerLandSum(t, i);
    return { opacity, transform: `translateY(${y}px)` };
  };

  return (
    <div className="stats-power-sum">
      <button type="button" className="stats-power-tap stats-power-sum__cell" style={piece(0)} onClick={() => onExplain(sum.startExplain)}>
        <b>{sum.start}</b>
        <span>{sum.startLabel}</span>
      </button>
      <i aria-hidden="true" style={piece(1)}>
        +
      </i>
      <button type="button" className="stats-power-tap stats-power-sum__cell" style={piece(2)} onClick={() => onExplain('games')}>
        <b data-tone={sum.tone ?? undefined}>{sum.move}</b>
        <span>{sum.games}</span>
      </button>
      <i aria-hidden="true" style={piece(3)}>
        =
      </i>
      <button
        type="button"
        className="stats-power-tap stats-power-sum__cell stats-power-sum__cell--power"
        style={piece(4)}
        onClick={() => onExplain('composite')}
      >
        <b>{sum.power}</b>
        <span>Power</span>
      </button>
    </div>
  );
}
