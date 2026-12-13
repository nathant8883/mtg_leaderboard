/** Clamp to 0-1 */
export function clamp01(x: number): number {
  'worklet';
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

/** Fast start, soft landing. Input outside 0-1 is clamped. */
export function easeOutCubic(x: number): number {
  'worklet';
  return 1 - Math.pow(1 - clamp01(x), 3);
}

/** Overshoots a little past 1, then settles. Input outside 0-1 is clamped. */
export function easeOutBack(x: number): number {
  const c = 1.7;
  const k = clamp01(x) - 1;
  return 1 + (c + 1) * Math.pow(k, 3) + c * Math.pow(k, 2);
}
