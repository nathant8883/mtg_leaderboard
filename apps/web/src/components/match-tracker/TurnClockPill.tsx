import { formatTurnTime } from '@podpal/core';
import { Timer } from 'lucide-react';

/**
 * A seat's turn clock (the live game's look, index.css TURN TIMERS): this turn large and the
 * total on whoever's turn it is, the total alone on everyone else. Tapping someone else's
 * hands them the turn.
 */
export function TurnClockPill({ time, out, onHand }: { time: { turn: number | null; total: number }; out: boolean; onHand?: () => void }) {
  const on = time.turn != null;
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();
  return (
    <button
      type="button"
      className={`turn-clock${on ? ' on' : ''}${out ? ' out' : ''}`}
      onClick={(e) => {
        e.stopPropagation();
        onHand?.();
      }}
      onTouchStart={stop}
      onTouchMove={stop}
      onTouchEnd={stop}
      disabled={!onHand && !on}
    >
      {on ? (
        <>
          <Timer />
          <span className="turn-clock-now">{formatTurnTime(time.turn!)}</span>
          <span className="turn-clock-sep" />
        </>
      ) : null}
      <span className="turn-clock-label">Total</span>
      <span>{formatTurnTime(time.total)}</span>
    </button>
  );
}
