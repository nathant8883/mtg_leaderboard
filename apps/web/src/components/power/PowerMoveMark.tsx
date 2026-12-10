import type { PowerMove } from '@podpal/core';

/** A move since the last game night: a small triangle and the amount, in the gain or loss colour. */
export function PowerMoveMark({ move }: { move: PowerMove }) {
  return (
    <span className="stats-move" data-up={move.up || undefined} aria-label={`${move.up ? 'Up' : 'Down'} ${move.text}`}>
      <svg width="7" height="6" viewBox="0 0 7 6" aria-hidden="true">
        <path d={move.up ? 'M3.5 0 7 6H0Z' : 'M0 0h7L3.5 6Z'} fill="currentColor" />
      </svg>
      {move.text}
    </span>
  );
}
