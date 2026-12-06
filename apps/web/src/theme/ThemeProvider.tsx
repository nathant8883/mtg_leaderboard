import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';

import {
  applyTheme,
  readPreference,
  resolveTheme,
  SYSTEM_DAY_QUERY,
  THEME_STORAGE_KEY,
  writePreference,
  type ThemePreference,
  type ThemeValue,
} from './theme';
import { ThemeContext } from './useTheme';

function subscribeToSystem(onChange: () => void) {
  const query = window.matchMedia(SYSTEM_DAY_QUERY);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

const systemIsDay = () => window.matchMedia(SYSTEM_DAY_QUERY).matches;

/**
 * Night and day. The preference lives in localStorage; index.html sets data-theme
 * before first paint and this keeps it in step afterwards.
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preference, setStored] = useState<ThemePreference>(readPreference);
  const resolved = resolveTheme(preference, useSyncExternalStore(subscribeToSystem, systemIsDay));

  useEffect(() => {
    applyTheme(resolved);
  }, [resolved]);

  // Another tab changed the preference
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === THEME_STORAGE_KEY || event.key === null) setStored(readPreference());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const setPreference = useCallback((next: ThemePreference) => {
    writePreference(next);
    setStored(next);
  }, []);

  const value = useMemo<ThemeValue>(() => ({ preference, resolved, setPreference }), [preference, resolved, setPreference]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
