/** Web export: the theme preference in localStorage (the key-value store's synchronous read needs cross-origin isolation there). */
import { parsePreference, THEME_STORAGE_KEY, type ThemePreference } from '@/theme/theme';

export function loadPreference(): ThemePreference {
  try {
    return parsePreference(localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return 'system';
  }
}

export function savePreference(preference: ThemePreference): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, preference);
  } catch {
    // Storage can be unavailable; the choice then lasts for this visit
  }
}
