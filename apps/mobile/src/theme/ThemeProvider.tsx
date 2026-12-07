/**
 * Night and day for the whole app. The preference (system, night or day) is kept on the
 * device and defaults to system. The navigation theme, the status bar and the root view
 * behind every screen follow the theme on screen.
 */
import { DarkTheme, DefaultTheme, ThemeProvider as NavigationThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Appearance, useColorScheme } from 'react-native';

import { loadPreference, savePreference } from '@/theme/preferenceStore';
import { appThemes, resolveThemeName, type Theme, type ThemeName, type ThemePreference } from '@/theme/theme';

export interface ThemeValue extends Theme {
  preference: ThemePreference;
  setPreference: (preference: ThemePreference) => void;
}

const ThemeContext = createContext<ThemeValue | null>(null);

/** What the OS is told, so alerts, pickers and keyboards match the theme on screen. */
const NATIVE_SCHEME = { system: 'auto', night: 'dark', day: 'light' } as const;

function navigationTheme({ name, colors }: Theme) {
  const base = name === 'night' ? DarkTheme : DefaultTheme;
  return {
    ...base,
    colors: {
      ...base.colors,
      background: colors.bgCanvas,
      card: colors.bgSurface,
      border: colors.lineSubtle,
      primary: colors.accent,
      text: colors.textPrimary,
      notification: colors.accent,
    },
  };
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const scheme = useColorScheme();
  const [preference, setStored] = useState<ThemePreference>(loadPreference);
  const theme = appThemes[resolveThemeName(preference, scheme)];

  useEffect(() => {
    // Not on the web export: react-native-web has no override
    Appearance.setColorScheme?.(NATIVE_SCHEME[preference]);
  }, [preference]);

  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(theme.colors.bgCanvas);
  }, [theme]);

  const setPreference = useCallback((next: ThemePreference) => {
    savePreference(next);
    setStored(next);
  }, []);

  const value = useMemo<ThemeValue>(() => ({ ...theme, preference, setPreference }), [theme, preference, setPreference]);
  const navigation = useMemo(() => navigationTheme(theme), [theme]);

  return (
    <ThemeContext value={value}>
      <NavigationThemeProvider value={navigation}>
        <StatusBar style={theme.name === 'night' ? 'light' : 'dark'} />
        {children}
      </NavigationThemeProvider>
    </ThemeContext>
  );
}

/**
 * Draws its children in one theme whatever the app is in: the season recap is night in both.
 * Only what reads `useTheme()` follows (the kit, `makeStyles`); the status bar and navigation do not.
 */
export function ThemeScope({ theme, children }: { theme: ThemeName; children: ReactNode }) {
  const outer = useTheme();
  const value = useMemo<ThemeValue>(() => ({ ...outer, ...appThemes[theme] }), [outer, theme]);
  return <ThemeContext value={value}>{children}</ThemeContext>;
}

/** { name, colors, type, space, radius, size, elevation, motion, preference, setPreference } */
export function useTheme(): ThemeValue {
  const value = use(ThemeContext);
  if (!value) throw new Error('useTheme must be used inside ThemeProvider');
  return value;
}
