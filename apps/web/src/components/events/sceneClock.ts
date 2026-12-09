import {
  SCENE_CARD_HEIGHT,
  SCENE_CARD_WIDTH,
  sceneStage,
  TV_STAGE_HEIGHT,
  TV_STAGE_WIDTH,
  tvStageFit,
  type SceneKind,
  type SceneStage,
  type SceneCardFrame,
  type SceneDotsFrame,
  type SceneFade,
  type SceneHeadFrame,
} from '@podpal/core';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useSyncExternalStore } from 'react';

/*
 * What the event's scenes share on web: the clock that runs them and the writes that put a frame
 * on the page. A frame is written straight to the elements' styles, not through React, so a TV
 * keeps up at sixty frames a second.
 */

function subscribeResize(onChange: () => void) {
  window.addEventListener('resize', onChange);
  return () => window.removeEventListener('resize', onChange);
}
const readWidth = () => window.innerWidth;
const readHeight = () => window.innerHeight;

/** The window's size, kept up to date */
export function useViewport(): { width: number; height: number } {
  const width = useSyncExternalStore(subscribeResize, readWidth, readWidth);
  const height = useSyncExternalStore(subscribeResize, readHeight, readHeight);
  return { width, height };
}

/** The phone's scenes keep to the app's column */
const PHONE_COLUMN = 560;

export interface SceneScreenStage {
  stage: SceneStage;
  /** Where the stage sits on the screen, and at what scale */
  left: number;
  top: number;
  scale: number;
}

/** The stage for a scene on this screen: a TV's 1280 by 720 fitted to it, or the phone's column */
export function useSceneStage(kind: SceneKind): SceneScreenStage {
  const { width, height } = useViewport();
  return useMemo(() => {
    if (kind === 'tv') {
      const scale = tvStageFit(width, height);
      return { stage: sceneStage('tv'), left: (width - TV_STAGE_WIDTH * scale) / 2, top: (height - TV_STAGE_HEIGHT * scale) / 2, scale };
    }
    const column = Math.min(width, PHONE_COLUMN);
    return { stage: sceneStage('phone', column, height), left: (width - column) / 2, top: 0, scale: 1 };
  }, [kind, width, height]);
}

/**
 * Runs a scene: `draw(t)` every frame from the moment it mounts until `length`, where the last
 * frame holds; `onDone` is called `hold` ms after that. A re-render (a poll, a resize) draws the
 * frame of the moment again without restarting the clock.
 */
export function useSceneClock(draw: (t: number) => void, length: number, onDone?: () => void, hold = 1500) {
  const drawRef = useRef(draw);
  const lengthRef = useRef(length);
  const doneRef = useRef(onDone);
  const timeRef = useRef(0);

  useLayoutEffect(() => {
    drawRef.current = draw;
    lengthRef.current = length;
    doneRef.current = onDone;
    draw(timeRef.current);
  });

  useEffect(() => {
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(now - start, lengthRef.current);
      timeRef.current = t;
      drawRef.current(t);
      if (t < lengthRef.current) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    const timer = window.setTimeout(() => doneRef.current?.(), lengthRef.current + hold);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [hold]);
}

/** Elements drawn from a list (the cards, the pods): `list.current[i]` is the i-th, `at(i)` is its ref */
export function useRefList<T extends HTMLElement>() {
  const list = useRef<(T | null)[]>([]);
  const at = useCallback(
    (index: number) => (el: T | null) => {
      list.current[index] = el;
    },
    [],
  );
  return [list, at] as const;
}

/** A card at its place: frames give its centre */
export function placeCard(el: HTMLElement | null, frame: SceneCardFrame) {
  if (!el) return;
  el.style.transform = `translate(${frame.x - SCENE_CARD_WIDTH / 2}px, ${frame.y - SCENE_CARD_HEIGHT / 2}px) rotate(${frame.rotate}deg) scale(${frame.scale})`;
  el.style.zIndex = String(Math.round(frame.z));
  el.style.opacity = String(frame.opacity);
  const flip = el.firstElementChild as HTMLElement | null;
  if (flip) flip.style.transform = `rotateY(${frame.flip}deg)`;
}

/** Something fading in as it rises or drops into place. Until it shows, it cannot be pressed. */
export function placeFade(el: HTMLElement | null, frame: SceneFade, x = 0) {
  if (!el) return;
  el.style.opacity = String(frame.opacity);
  el.style.transform = `translate(${x}px, ${frame.y}px)`;
  el.style.visibility = frame.opacity > 0 ? 'visible' : 'hidden';
}

export interface HeadElements {
  head: HTMLElement | null;
  name: HTMLElement | null;
  sub: HTMLElement | null;
  rule: HTMLElement | null;
}

/** The event's name, big or in the corner */
export function placeHead(els: HeadElements, frame: SceneHeadFrame) {
  const { head, name, sub, rule } = els;
  if (!head || !name) return;
  head.style.left = `${frame.x}px`;
  head.style.top = `${frame.y}px`;
  head.style.transform = `translateX(${frame.shift * 100}%)`;
  name.style.fontSize = `${frame.size}px`;
  name.style.maxWidth = `${frame.maxWidth}px`;
  name.style.opacity = String(frame.nameOpacity);
  name.style.transform = `translateY(${frame.nameY}px)`;
  name.style.letterSpacing = `${frame.letterSpacing}em`;
  if (sub) sub.style.opacity = String(frame.subOpacity);
  if (rule) {
    rule.style.opacity = String(frame.ruleOpacity);
    rule.style.transform = `scaleX(${frame.ruleScale})`;
  }
}

/** The round dots: the rounds done, the one being played, and the words beside them */
export function placeDots(el: HTMLElement | null, frame: SceneDotsFrame) {
  if (!el) return;
  placeFade(el, frame);
  const dots = el.querySelectorAll('i');
  dots.forEach((dot, index) => {
    dot.className = index < frame.done ? 'done' : index === frame.current - 1 ? 'now' : '';
  });
  const label = el.querySelector('span');
  if (label && label.textContent !== frame.label) label.textContent = frame.label;
}
