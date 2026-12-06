import { StyleSheet, type ImageStyle, type TextStyle, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { appThemes, type Theme, type ThemeName } from '@/theme/theme';

type NamedStyles<T> = { [K in keyof T]: ViewStyle | TextStyle | ImageStyle };

/**
 * Styles that depend on the theme. The StyleSheet is built once per theme, the first
 * time a component asks for it, and shared by every component that uses the hook:
 *
 *   const useStyles = makeStyles(({ colors, space, type }) => ({
 *     title: { ...type.title, color: colors.textPrimary, marginBottom: space[2] },
 *   }));
 *   // in the component
 *   const styles = useStyles();
 */
export function makeStyles<T extends NamedStyles<T>>(factory: (theme: Theme) => T): () => T {
  const sheets = new Map<ThemeName, T>();
  const sheetFor = (name: ThemeName): T => {
    let sheet = sheets.get(name);
    if (!sheet) {
      sheet = StyleSheet.create(factory(appThemes[name]));
      sheets.set(name, sheet);
    }
    return sheet;
  };
  return function useStyles() {
    return sheetFor(useTheme().name);
  };
}
