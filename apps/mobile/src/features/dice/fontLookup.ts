import type { SkTypeface } from '@shopify/react-native-skia';

import type { DiceFontLookup } from './skiaPen';

/** The face for a family and weight: the exact cut, or the family's nearest weight */
export function lookupIn(faces: Record<string, SkTypeface | null>): DiceFontLookup {
  return (family, weight) => {
    const exact = faces[`${family}-${weight}`];
    if (exact) return exact;
    let best: SkTypeface | null = null;
    let gap = Infinity;
    for (const [key, face] of Object.entries(faces)) {
      const [f, w] = key.split('-');
      if (f !== family || !face) continue;
      const d = Math.abs(Number(w) - weight);
      if (d < gap) {
        gap = d;
        best = face;
      }
    }
    return best;
  };
}
