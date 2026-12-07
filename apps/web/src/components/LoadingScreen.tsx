import { useLayoutEffect, useRef } from 'react';
import { loadingKnotAfterLaunch } from '@podpal/core';
import { useReducedMotion } from './match-tracker/useReducedMotion';

/**
 * The loading screen: the knot's four drops bloom in turn, then the wordmark and the orange
 * bar, round and round until the app is ready.
 *
 * As drawn by the stylesheet alone (styles/play.css) it is the design's still frame, which is
 * also what index.html shows at first paint (#launch): this screen takes over from that one
 * in the same frame, then plays on from there (loadingKnotAfterLaunch). With reduced motion
 * it stays on the still frame.
 */
export function LoadingScreen() {
  const stack = useRef<HTMLDivElement>(null);
  const still = useReducedMotion();

  useLayoutEffect(() => {
    const root = stack.current;
    if (!root || still) return;
    const petals = [...root.querySelectorAll<HTMLElement>('.play-loading__petal')];
    const glow = root.querySelector<HTMLElement>('.play-loading__glow');
    const word = root.querySelector<HTMLElement>('.play-loading__word');
    const bar = root.querySelector<HTMLElement>('.play-loading__bar');
    const fill = root.querySelector<HTMLElement>('.play-loading__bar i');
    if (!glow || !word || !bar || !fill) return;
    const parts = [root, glow, word, bar, fill, ...petals];

    const started = performance.now();
    let frame = 0;
    const draw = (now: number) => {
      const at = loadingKnotAfterLaunch(now - started);
      petals.forEach((petal, index) => {
        petal.style.opacity = String(at.petals[index].opacity);
        petal.style.transform = `scale(${at.petals[index].scale})`;
      });
      glow.style.opacity = String(at.glow.opacity);
      glow.style.transform = `scale(${at.glow.scale})`;
      word.style.opacity = String(at.wordmark.opacity);
      word.style.transform = `translateY(${at.wordmark.translateY}px)`;
      bar.style.opacity = String(at.bar.opacity);
      fill.style.transform = `scaleX(${at.bar.fill})`;
      root.style.opacity = String(at.opacity);
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(frame);
      // Back to the stylesheet's still frame
      for (const part of parts) {
        part.style.opacity = '';
        part.style.transform = '';
      }
    };
  }, [still]);

  return (
    <div className="play-loading" role="status" aria-label="Loading">
      <div ref={stack} className="play-loading__stack">
        <div className="play-loading__knot">
          <span className="play-loading__glow" />
          <span className="play-loading__petal" />
          <span className="play-loading__petal" />
          <span className="play-loading__petal" />
          <span className="play-loading__petal" />
        </div>
        <div className="play-loading__word">PodPal</div>
        <div className="play-loading__bar">
          <i />
        </div>
      </div>
    </div>
  );
}
