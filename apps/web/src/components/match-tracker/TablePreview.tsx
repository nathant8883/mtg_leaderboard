import { useLayoutEffect, useRef } from 'react';
import { PREVIEW_REDRAW_MS, previewSeatFrame, previewTable, seatGridArea, seatGridColumns, type Facing } from '@podpal/core';
import { useReducedMotion } from './useReducedMotion';

interface TablePreviewProps {
  playerCount: number;
  life: number;
  facing: Facing;
}

/**
 * The table a game started from New game will have: one panel per seat, the life total in
 * each turned the way its player reads it. It redraws when the table changes shape (each
 * seat fades and scales in, a little after the one before); a new life total just appears.
 */
function TablePreview({ playerCount, life, facing }: TablePreviewProps) {
  const felt = useRef<HTMLDivElement>(null);
  const still = useReducedMotion();
  const table = previewTable(playerCount, facing);

  useLayoutEffect(() => {
    const seats = felt.current ? ([...felt.current.children] as HTMLElement[]) : [];
    const settle = () => {
      for (const seat of seats) {
        seat.style.opacity = '';
        seat.style.transform = '';
      }
    };
    if (still) {
      settle();
      return;
    }

    const started = performance.now();
    let frame = 0;
    const draw = (now: number) => {
      const elapsed = now - started;
      if (elapsed >= PREVIEW_REDRAW_MS) {
        settle();
        return;
      }
      seats.forEach((seat, index) => {
        const { opacity, scale } = previewSeatFrame(elapsed, index);
        seat.style.opacity = String(opacity);
        seat.style.transform = `scale(${scale})`;
      });
      frame = requestAnimationFrame(draw);
    };
    // The first frame is drawn before the new table is ever painted whole
    draw(started);
    return () => {
      cancelAnimationFrame(frame);
      settle();
    };
  }, [playerCount, facing, still]);

  return (
    <div
      ref={felt}
      className="play-felt"
      style={{ gridTemplateColumns: seatGridColumns(table) }}
      role="img"
      aria-label={`${playerCount} players, ${life} life`}
    >
      {table.seats.map((seat) => (
        <div key={seat.position} className="play-felt__seat" style={seatGridArea(seat)}>
          <b style={{ transform: `rotate(${seat.rotation}deg)` }}>{life}</b>
        </div>
      ))}
    </div>
  );
}

export default TablePreview;
