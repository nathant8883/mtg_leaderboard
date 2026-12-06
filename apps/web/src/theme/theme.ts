import { themes, type ThemeName } from '@podpal/tokens';

/** What the player picked. `system` follows the device. */
export type ThemePreference = 'system' | ThemeName;

export interface ThemeValue {
  preference: ThemePreference;
  /** The theme on screen. */
  resolved: ThemeName;
  setPreference: (preference: ThemePreference) => void;
}

/** localStorage key. The inline script in index.html reads the same key before first paint. */
export const THEME_STORAGE_KEY = 'podpal.theme';

export const SYSTEM_DAY_QUERY = '(prefers-color-scheme: light)';

const isPreference = (value: unknown): value is ThemePreference => value === 'system' || value === 'night' || value === 'day';

export function readPreference(): ThemePreference {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    return isPreference(stored) ? stored : 'system';
  } catch {
    return 'system';
  }
}

export function writePreference(preference: ThemePreference): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, preference);
  } catch {
    // Storage can be unavailable (private mode); the choice then lasts for this visit
  }
}

export function resolveTheme(preference: ThemePreference, systemIsDay: boolean): ThemeName {
  if (preference === 'system') return systemIsDay ? 'day' : 'night';
  return preference;
}

/** Puts the theme on <html> and matches the browser chrome to the canvas. */
export function applyTheme(resolved: ThemeName): void {
  document.documentElement.dataset.theme = resolved;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', themes[resolved].bgCanvas);
}
