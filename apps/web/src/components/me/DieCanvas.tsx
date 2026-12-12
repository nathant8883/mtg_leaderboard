import { drawDie, type DieFrame, type Pen } from '@podpal/core';
import { useEffect, useRef } from 'react';

/**
 * A die drawn by @podpal/core: still, or playing from when it first shows. `frame` gives the
 * picture for the canvas's size and the ms since it started; a still one is drawn again when
 * `still` (a key for what it shows) or its size changes.
 */
export function DieCanvas({ frame, playing = false, still, className, label }: {
  frame: (w: number, h: number, elapsed: number) => DieFrame;
  playing?: boolean;
  still?: string;
  className?: string;
  label?: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const latest = useRef(frame);

  useEffect(() => {
    latest.current = frame;
  }, [frame]);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx) return;
    let raf = 0;
    let gone = false;
    const start = performance.now();
    const paint = () => {
      if (gone) return;
      const w = el.clientWidth;
      const h = el.clientHeight;
      const dpr = window.devicePixelRatio || 1;
      if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) {
        el.width = Math.round(w * dpr);
        el.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      if (w > 0 && h > 0) drawDie(ctx as unknown as Pen, latest.current(w, h, performance.now() - start));
      if (playing) raf = requestAnimationFrame(paint);
    };
    // The dice's faces are Archivo and Eczar: draw once they are in
    void document.fonts.ready.then(() => {
      raf = requestAnimationFrame(paint);
    });
    const resized = new ResizeObserver(() => {
      if (!playing) raf = requestAnimationFrame(paint);
    });
    resized.observe(el);
    return () => {
      gone = true;
      cancelAnimationFrame(raf);
      resized.disconnect();
    };
  }, [playing, still]);

  return <canvas ref={canvas} className={className} role="img" aria-label={label} />;
}
