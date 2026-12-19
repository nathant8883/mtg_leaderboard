/**
 * The pure parts of How PodPal works: what the foot of a panel holds, which panel a swipe has
 * landed on, and which commander art each picture borrows. No React Native here, so it runs under vitest.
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

/**
 * `count` pictures of commander art for one panel, taken in turn from `art` starting at `from`
 * (so the panels don't all show the same faces), or null for each when there is no art at all.
 */
export function learnArt(art: readonly string[], count: number, from = 0): (string | null)[] {
  return Array.from({ length: count }, (_, index) => (art.length ? art[(from + index) % art.length] : null));
}
