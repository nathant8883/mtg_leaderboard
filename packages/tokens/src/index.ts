/**
 * Design tokens: the one source for Pod Pal's colors, gradients and spacing.
 * The web app's Tailwind classes and the mobile app's StyleSheets both read these.
 */

export const colors = {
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

export const gradients = {
  primary: ['#667EEA', '#764BA2'],
  card: ['#1A1B1E', '#1C1D21'],
  gold: ['#FFD700', '#FFA500'],
  silver: ['#C0C0C0', '#A8A8A8'],
  bronze: ['#CD7F32', '#B87333'],
} as const;

export const tierColors = {
  S: { color: '#FFD700', colorLight: '#FFA500' },
  A: { color: '#33D9B2', colorLight: '#00C9A7' },
  B: { color: '#4FACFE', colorLight: '#00F2FE' },
  C: { color: '#FFA500', colorLight: '#FF8C00' },
  D: { color: '#FF6B6B', colorLight: '#FF5252' },
} as const;

export type Tier = keyof typeof tierColors;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radii = {
  sm: 6,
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
  xxl: 32,
} as const;
