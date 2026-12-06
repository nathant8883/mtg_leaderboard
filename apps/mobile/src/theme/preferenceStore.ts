/** The theme preference on the device, in the app's key-value store. Read synchronously so the first frame has it. */
import Storage from 'expo-sqlite/kv-store';

import { parsePreference, THEME_STORAGE_KEY, type ThemePreference } from '@/theme/theme';

export function loadPreference(): ThemePreference {
  try {
    return parsePreference(Storage.getItemSync(THEME_STORAGE_KEY));
  } catch {
    return 'system';
  }
}

export function savePreference(preference: ThemePreference): void {
  Storage.setItemAsync(THEME_STORAGE_KEY, preference).catch(() => {});
}
