import { dieMoment, dieSizeFor, drawDie, type DieState, type Pen } from '@podpal/core';
import { useEffect, useRef } from 'react';

/** The seat's corner radius in the live game (.player-card) */
const SEAT_RADIUS = 16;

/**
 * A seat's die in the first-player roll: the player's own die, drawn by @podpal/core over the
 * whole seat at every frame until the roll is over. It reads the seat's size before any turn, so
 * it sits in the seat's own frame at every facing.
 */
export function SeatDie({ die, seat, state }: { die?: string | null; seat: number; state: DieState }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const latest = useRef(state);

  useEffect(() => {
    latest.current = state;
  }, [state]);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx) return;
    let frame = 0;
    // The dice's faces are Archivo and Eczar, which the live game itself doesn't use
    for (const font of ['300 50px Archivo', '900 50px Archivo', '700 50px Eczar']) void document.fonts?.load(font);
    const draw = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      const dpr = window.devicePixelRatio || 1;
      const pw = Math.round(w * dpr);
      const ph = Math.round(h * dpr);
      if (el.width !== pw || el.height !== ph) {
        el.width = pw;
        el.height = ph;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const moment = dieMoment(latest.current, Date.now());
      if (moment && w > 0 && h > 0) {
        drawDie(ctx as unknown as Pen, { die, w, h, radius: SEAT_RADIUS, size: dieSizeFor(w, h), seat, ...moment });
      }
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [die, seat]);

  const value = state.finalValue;
  return <canvas ref={canvas} className="seat-die" role="img" aria-label={value != null ? String(value) : undefined} />;
}
