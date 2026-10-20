import type { DraftSet } from '../services/api';
import { getSetColors } from '@podpal/core';

export { getSetColors } from '@podpal/core';

/**
 * Build a CSS gradient string for the header background based on draft sets.
 * - Single set: subtle tint from that set's color
 * - Multi-set: blend of first two set colors
 * - No sets: returns empty string (use default background)
 */
export function getSetGradientCSS(sets: DraftSet[]): string {
  if (!sets || sets.length === 0) return '';

  if (sets.length === 1) {
    const { color } = getSetColors(sets[0].code);
    return `linear-gradient(135deg, ${color}18 0%, transparent 60%)`;
  }

  // Multi-set: blend first two
  const c1 = getSetColors(sets[0].code).color;
  const c2 = getSetColors(sets[1].code).color;
  return `linear-gradient(135deg, ${c1}15 0%, ${c2}12 50%, transparent 80%)`;
}
