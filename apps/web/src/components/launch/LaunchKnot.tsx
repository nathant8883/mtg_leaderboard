import { useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { LOADING_CYCLE_MS, LOADING_STILL_MS, loadingKnotTimeline } from '@podpal/core';

/**
 * The website's launch: the knot plays once over the app (its four drops bloom, the wordmark and
 * the bar come in, the bar fills) and fades away into the app. index.html's launch screen shows the
 * plain canvas until it starts (play.css); with reduced motion there is none, and the launch
 * screen's still knot gives way to the app as it always has.
 */
const reduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// The app is drawn under the knot once it is still (bar full), so its first render, a launch's
// heaviest work, never lands on a frame of the bloom
let appOpen = reduced;
const listeners = new Set<() => void>();
function openApp() {
  if (appOpen) return;
  appOpen = true;
  listeners.forEach((listener) => listener());
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function AfterLaunch({ children }: { children: ReactNode }) {
  const open = useSyncExternalStore(subscribe, () => appOpen);
  return open ? children : null;
}

export function LaunchKnot() {
  const stack = useRef<HTMLDivElement>(null);
  const screen = useRef<HTMLDivElement>(null);
  const [done, setDone] = useState(reduced);

  useLayoutEffect(() => {
    const root = stack.current;
    const cover = screen.current;
    if (done || !root || !cover) return;
    const petals = [...root.querySelectorAll<HTMLElement>('.play-loading__petal')];
    const glow = root.querySelector<HTMLElement>('.play-loading__glow');
    const word = root.querySelector<HTMLElement>('.play-loading__word');
    const bar = root.querySelector<HTMLElement>('.play-loading__bar');
    const fill = root.querySelector<HTMLElement>('.play-loading__bar i');
    if (!glow || !word || !bar || !fill) return;

    const paint = (t: number) => {
      const at = loadingKnotTimeline(t);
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
      // The whole screen fades away at the loop's end, the app under it
      cover.style.opacity = String(at.opacity);
    };
    // Its first frame (nothing yet) before the first paint, not the stylesheet's still frame
    paint(0);

    let started = -1;
    let frame = 0;
    const loop = (now: number) => {
      if (started < 0) started = now;
      const t = now - started;
      if (t >= LOADING_CYCLE_MS) {
        openApp();
        setDone(true);
        return;
      }
      paint(t);
      if (t >= LOADING_STILL_MS) openApp();
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [done]);

  if (done) return null;
  return (
    <div ref={screen} className="play-loading play-loading--intro" aria-hidden="true">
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
