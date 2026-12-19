/**
 * The pure parts of How PodPal works: what the foot of a panel holds, which panel a swipe has
 * landed on, and how big each screenshot is drawn. No React Native here, so it runs under vitest.
 */

/** Next on every panel but the last; there, Done for someone in a pod and Start a pod with Join for someone without one. */
export type LearnFoot = 'next' | 'done' | 'join';

export function learnFoot(index: number, count: number, inPod: boolean): LearnFoot {
  if (index < count - 1) return 'next';
  return inPod ? 'done' : 'join';
}

/** The panel a sideways scroll has come to rest on, kept between the first and the last. */
export function learnPage(offset: number, width: number, count: number): number {
  if (!(width > 0) || count < 1) return 0;
  return Math.min(count - 1, Math.max(0, Math.round(offset / width)));
}

export interface LearnSize {
  width: number;
  height: number;
}

/**
 * How big each of a panel's screenshots is drawn, stacked in a frame of `box` (room already taken
 * off for padding and anything under them) with `gap` between: each keeps its shape and is as large
 * as its share of the height allows, a landscape one no wider than `wideMax`.
 */
export function learnShotSizes(shots: readonly LearnSize[], box: LearnSize, gap: number, wideMax: number): LearnSize[] {
  if (!shots.length) return [];
  const share = Math.max(0, (box.height - gap * (shots.length - 1)) / shots.length);
  return shots.map((shot) => {
    const maxWidth = shot.width > shot.height ? Math.min(box.width, wideMax) : box.width;
    const scale = Math.max(0, Math.min(maxWidth / shot.width, share / shot.height));
    return { width: Math.round(shot.width * scale), height: Math.round(shot.height * scale) };
  });
}
