/**
 * The loading screen: the knot's four petals bloom out of the centre in turn,
 * a glow rises behind them, the wordmark and bar come in, the bar fills, and
 * the whole thing dims away before it starts again.
 *
 * A pure port of `setT` in the design's screens/loading.html. Feed it the
 * milliseconds since the screen appeared; draw what comes back.
 */
import { clamp01, easeOutBack, easeOutCubic } from './easing';

/** One full loop */
export const LOADING_CYCLE_MS = 3400;
/** The still frame the design shows: everything in, the bar full, just before the fade */
export const LOADING_STILL_MS = 2800;

export interface LoadingKnotFrame {
  /** The four quarters of the logo: top, right, bottom, left */
  petals: { opacity: number; scale: number }[];
  glow: { opacity: number; scale: number };
  /** `translateY` in px: the wordmark rises into place */
  wordmark: { opacity: number; translateY: number };
  /** `fill` is the orange bar's scaleX, anchored left */
  bar: { opacity: number; fill: number };
  /** Opacity of the whole screen: the fade at the end of each loop */
  opacity: number;
}

export function loadingKnotTimeline(elapsedMs: number): LoadingKnotFrame {
  const t = (Number.isFinite(elapsedMs) ? Math.max(0, elapsedMs) : 0) % LOADING_CYCLE_MS;

  const petals = [0, 1, 2, 3].map((i) => {
    const x = (t - 120 - i * 150) / 420;
    return { opacity: easeOutCubic(x * 1.6), scale: 0.55 + 0.45 * easeOutBack(x) };
  });

  const g = (t - 760) / 900;
  const word = easeOutCubic((t - 700) / 420);

  return {
    petals,
    glow: {
      opacity: clamp01(g * 2) * (1 - clamp01((t - 1900) / 900) * 0.6),
      scale: 0.7 + 0.4 * easeOutCubic(g),
    },
    wordmark: { opacity: word, translateY: 10 * (1 - word) },
    bar: { opacity: easeOutCubic((t - 900) / 300), fill: easeOutCubic((t - 1000) / 1700) },
    opacity: 1 - clamp01((t - 3000) / 400),
  };
}

/** Reduced motion, and anywhere a single frame is wanted: the design's still */
export function loadingKnotStill(): LoadingKnotFrame {
  return loadingKnotTimeline(LOADING_STILL_MS);
}
