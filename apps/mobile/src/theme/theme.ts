/**
 * The app theme: the v2 tokens for night or day. Pure data and logic, no React Native,
 * so it runs under vitest.
 */
import { elevation, motion, radius, size, space, themes, type, type ThemeColors, type ThemeName } from '@podpal/tokens';

export type { ThemeColors, ThemeName };

/** What the player picked. `system` follows the device. */
export type ThemePreference = 'system' | ThemeName;

export interface Theme {
  name: ThemeName;
  colors: ThemeColors;
  type: typeof type;
  space: typeof space;
  radius: typeof radius;
  size: typeof size;
  elevation: typeof elevation;
  motion: typeof motion;
}

const build = (name: ThemeName): Theme => ({ name, colors: themes[name], type, space, radius, size, elevation, motion });

/** One object per theme for the life of the app, so styles can be memoised on it. */
export const appThemes: Record<ThemeName, Theme> = { night: build('night'), day: build('day') };

/** Key in the device's key-value store (and in localStorage on the web export). */
export const THEME_STORAGE_KEY = 'podpal.theme';

export const THEME_PREFERENCES: readonly ThemePreference[] = ['system', 'night', 'day'];

/** What's stored, or night when nothing (or nothing known) is: night is the default. */
export function parsePreference(stored: string | null | undefined): ThemePreference {
  return stored === 'system' || stored === 'night' || stored === 'day' ? stored : 'night';
}

/** `scheme` is what the OS reports; anything but light is night. */
export function resolveThemeName(preference: ThemePreference, scheme: 'light' | 'dark' | null | undefined): ThemeName {
  if (preference !== 'system') return preference;
  return scheme === 'light' ? 'day' : 'night';
}
