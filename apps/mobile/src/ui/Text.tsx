import { createContext, use } from 'react';
import { Platform, Text as NativeText, type TextProps as NativeTextProps, type TextStyle } from 'react-native';

import { makeStyles, useTheme, type Theme, type ThemeColors } from '@/theme';

/** One per text style in the tokens. */
export type TextVariant = keyof Theme['type'];
/** A colour token by name: `textSecondary`, `accent`, `signalGain`. */
export type TextColor = keyof ThemeColors;

export interface TextProps extends NativeTextProps {
  /** Default `body`. Inside another `Text` the default is the outer text's style. */
  variant?: TextVariant;
  /** Default `textPrimary`. Inside another `Text` the default is the outer text's colour. */
  color?: TextColor;
  align?: TextStyle['textAlign'];
  /** Figures of equal width, for numbers that line up or count. The stat styles have them already. */
  tabular?: boolean;
}

/** True inside a `Text`: a nested one changes only what it is asked to. */
const Nested = createContext(false);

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

// Android 15 breaks a line by where its ink ends, but React Native sizes a text by its letters' advances: a
// text that is as wide as its words can then lose its last word to a second line that has no room ("Game not
// found" drew as "Game not"). A space at the end is counted in the width and ignored by the line breaker, so a
// small one gives the line the room it needs.
const SLACK = Platform.OS === 'android';

/** Text in one of the token styles. Use it for every piece of text on a v2 screen. */
export function Text({ variant, color, align, tabular, style, children, ...rest }: TextProps) {
  const styles = useStyles();
  const { colors, type } = useTheme();
  const nested = use(Nested);
  const shape = variant ?? (nested ? undefined : 'body');
  const ink = color ?? (nested ? undefined : 'textPrimary');
  return (
    <Nested value>
      <NativeText
        {...rest}
        style={[!nested && styles.base, shape && styles[shape], ink && { color: colors[ink] }, align && { textAlign: align }, tabular && styles.tabular, style]}
      >
        {children}
        {SLACK && !nested && children != null && children !== false ? (
          <NativeText style={{ fontSize: type[shape ?? 'body'].fontSize / 4 }}> </NativeText>
        ) : null}
      </NativeText>
    </Nested>
  );
}
