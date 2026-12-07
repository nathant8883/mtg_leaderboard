/** Small helpers the kit's components share. `alpha`, `mix`, `artInk`, `elevationStyle` and `artScrim` are exported from the kit. */
import { nightColors, scrims, webElevation, type ThemeName } from '@podpal/tokens';

/** Text and icons on commander art stay light in both themes. */
export const onArt = nightColors.textPrimary;
/** Ink on a rarity-coloured or light-on-art fill. */
export const onArtInverse = nightColors.textInverse;
/** The dark the scrims and the chips over art are mixed from. */
export const artShade = nightColors.bgCanvas;
/** What art is veiled with when it is greyed down. */
export const artVeil = nightColors.lineSubtle;
/** The deeper dark of the scrim on a pulse card's art. */
export const artDeep = nightColors.bgSunken;

/** A six-digit token colour at an opacity, as rgba(). */
export function alpha(hex: string, opacity: number): string {
  const value = parseInt(hex.replace('#', ''), 16);
  return `rgba(${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255}, ${opacity})`;
}

/** Two six-digit token colours mixed: `share` of the first over the second, as rgb(). */
export function mix(hex: string, under: string, share: number): string {
  const a = parseInt(hex.replace('#', ''), 16);
  const b = parseInt(under.replace('#', ''), 16);
  const channel = (shift: number) => Math.round(((a >> shift) & 255) * share + ((b >> shift) & 255) * (1 - share));
  return `rgb(${channel(16)}, ${channel(8)}, ${channel(0)})`;
}

/** The colours of words, marks and shades on commander art: the night theme's, in night and in day. */
export const artInk = {
  text: nightColors.textPrimary,
  secondary: nightColors.textSecondary,
  tertiary: nightColors.textTertiary,
  inverse: nightColors.textInverse,
  accent: nightColors.accent,
  gain: nightColors.signalGain,
  loss: nightColors.signalLoss,
  canvas: nightColors.bgCanvas,
  raised: nightColors.bgRaised,
  sunken: nightColors.bgSunken,
  overlay: nightColors.bgOverlay,
  line: nightColors.lineSubtle,
} as const;

/**
 * Elevation as a box shadow: the token values the web kit uses, which React Native draws
 * the same way on Android and iOS (its own shadow props and Android's `elevation` do not match).
 */
export function elevationStyle(theme: ThemeName, level: 1 | 2 | 3): { boxShadow: string } {
  return { boxShadow: webElevation[theme][level] };
}

/** The scrim that keeps text readable over commander art. */
export function artScrim(theme: ThemeName): string {
  return scrims[theme].art;
}

export const MINUS = '−';
export const EN_DASH = '–';
export const EM_DASH = '—';

/** "+15", "−8", "0" */
export function signed(value: number): string {
  if (value > 0) return `+${value}`;
  if (value < 0) return `${MINUS}${Math.abs(value)}`;
  return '0';
}

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}
