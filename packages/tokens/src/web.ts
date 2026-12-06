/**
 * Web-only token values: what the design's tokens.css carries beyond the shared tokens.
 * Native reads `elevation` and the static font cuts instead. tokens.css is generated from here.
 */
import type { ThemeName } from './index';

/** Font stacks behind --font-display and --font-ui. The web loads the two variable fonts. */
export const fontStacks = {
  display: ['Eczar', 'Iowan Old Style', 'Georgia', 'serif'],
  ui: ['Archivo', 'Helvetica Neue', 'Arial', 'sans-serif'],
} as const;

/**
 * Width of the condensed Archivo cuts, in percent: font-stretch on the web,
 * the wdth axis the native ArchivoCondensed files are cut at.
 */
export const condensedWidth = 78;

/** Box shadows per theme. Lightness does the work; only sheets (3) cast a real shadow. */
export const webElevation: Record<ThemeName, Record<0 | 1 | 2 | 3, string>> = {
  night: {
    0: 'none',
    1: 'inset 0 1px 0 rgba(255, 255, 255, 0.04)',
    2: 'inset 0 1px 0 rgba(255, 255, 255, 0.06), 0 1px 2px rgba(0, 0, 0, 0.35)',
    3: '0 -1px 0 rgba(255, 255, 255, 0.06), 0 -16px 48px rgba(0, 0, 0, 0.55)',
  },
  day: {
    0: 'none',
    1: 'inset 0 1px 0 rgba(255, 255, 255, 0.6)',
    2: '0 1px 0 rgba(255, 255, 255, 0.7) inset, 0 1px 2px rgba(30, 32, 36, 0.14)',
    3: '0 -12px 40px rgba(30, 32, 36, 0.22)',
  },
};

/** The only gradients in v2: scrims that keep text readable over commander art. */
export const scrims: Record<ThemeName, { art: string }> = {
  night: { art: 'linear-gradient(180deg, rgba(12, 13, 15, 0) 30%, rgba(12, 13, 15, 0.92) 100%)' },
  day: { art: 'linear-gradient(180deg, rgba(12, 13, 15, 0) 30%, rgba(12, 13, 15, 0.88) 100%)' },
};

/** Durations that drop to 0ms under prefers-reduced-motion. */
export const reducedMotion = ['quick', 'base', 'slow'] as const;
