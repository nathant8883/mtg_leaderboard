/**
 * v1 design tokens, kept only until every screen has moved to v2.
 * Import them under their old names so nothing changes visually:
 *   import { legacyColors as colors } from '@podpal/tokens';
 * This file and every `legacy*` import are deleted when the last screen has moved.
 */

/** @deprecated v1 colours. Use the theme's `colors` (nightColors / dayColors). */
export const legacyColors = {
  background: '#141517',
  surface: '#1A1B1E',
  surfaceRaised: '#25262B',
  surfaceGradientEnd: '#1C1D21',
  border: '#2C2E33',
  text: '#FFFFFF',
  textBody: '#C1C2C5',
  textMuted: '#909296',
  textFaint: '#6B7280',
  primary: '#667EEA',
  primaryPressed: '#5568D3',
  secondary: '#764BA2',
  accentCyan: '#33D9B2',
  danger: '#FA5252',
  dangerPressed: '#E03131',
  warning: '#F59E0B',
  success: '#10B981',
} as const;

/** @deprecated v1 gradients. v2 has none except scrims over art; places take the rarity colours. */
export const legacyGradients = {
  primary: ['#667EEA', '#764BA2'],
  card: ['#1A1B1E', '#1C1D21'],
  gold: ['#FFD700', '#FFA500'],
  silver: ['#C0C0C0', '#A8A8A8'],
  bronze: ['#CD7F32', '#B87333'],
} as const;

/** @deprecated v1 tier colours. Use `tierRarity`. */
export const legacyTierColors = {
  S: { color: '#FFD700', colorLight: '#FFA500' },
  A: { color: '#33D9B2', colorLight: '#00C9A7' },
  B: { color: '#4FACFE', colorLight: '#00F2FE' },
  C: { color: '#FFA500', colorLight: '#FF8C00' },
  D: { color: '#FF6B6B', colorLight: '#FF5252' },
} as const;

export type Tier = keyof typeof legacyTierColors;

/** @deprecated v1 spacing. Use `space`. */
export const legacySpacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

/** @deprecated v1 radii. Use `radius`. */
export const legacyRadii = {
  sm: 6,
  md: 8,
  lg: 12,
  pill: 999,
} as const;

/** @deprecated v1 font sizes. Use `type`. */
export const legacyFontSizes = {
  xs: 12,
  sm: 14,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
} as const;
