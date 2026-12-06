import { Text as NativeText, type TextProps as NativeTextProps, type TextStyle } from 'react-native';

import { makeStyles, useTheme, type Theme, type ThemeColors } from '@/theme';

/** One per text style in the tokens. */
export type TextVariant = keyof Theme['type'];
/** A colour token by name: `textSecondary`, `accent`, `signalGain`. */
export type TextColor = keyof ThemeColors;

export interface TextProps extends NativeTextProps {
  /** Default `body`. */
  variant?: TextVariant;
  /** Default `textPrimary`. */
  color?: TextColor;
  align?: TextStyle['textAlign'];
  /** Figures of equal width, for numbers that line up or count. The stat styles have them already. */
  tabular?: boolean;
}

const useStyles = makeStyles(({ type }) => ({
  displayXl: type.displayXl,
  displayL: type.displayL,
  displayM: type.displayM,
  displayS: type.displayS,
  title: type.title,
  body: type.body,
  bodyS: type.bodyS,
  label: type.label,
  caption: type.caption,
  statL: type.statL,
  statM: type.statM,
  statS: type.statS,
  life: type.life,
  // Android pads every line for accents by default, which sets the same text lower than iOS does
  base: { includeFontPadding: false },
  tabular: { fontVariant: ['tabular-nums', 'lining-nums'] },
}));

/** Text in one of the token styles. Use it for every piece of text on a v2 screen. */
export function Text({ variant = 'body', color = 'textPrimary', align, tabular, style, ...rest }: TextProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <NativeText
      {...rest}
      style={[styles.base, styles[variant], { color: colors[color] }, align && { textAlign: align }, tabular && styles.tabular, style]}
    />
  );
}
