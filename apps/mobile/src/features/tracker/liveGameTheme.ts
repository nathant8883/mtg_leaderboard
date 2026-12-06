/**
 * The live game's own colours and sizes, frozen at their v1 values.
 * The life tracking screen keeps its look whatever happens to the app's design tokens
 * and theme, so its files read these instead of @podpal/tokens.
 */

export const colors = {
  background: '#141517',
  surface: '#1A1B1E',
  border: '#2C2E33',
  text: '#FFFFFF',
  textBody: '#C1C2C5',
  textMuted: '#909296',
  textFaint: '#6B7280',
  primary: '#667EEA',
  success: '#10B981',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
} as const;

export const radii = {
  md: 8,
  lg: 12,
  pill: 999,
} as const;

export const fontSizes = {
  xs: 12,
  sm: 14,
  md: 16,
  lg: 20,
  xl: 24,
} as const;
