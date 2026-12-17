import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Platform, StyleSheet, TextInput, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';

import { makeStyles, useTheme } from '@/theme';
import { codeCursor, codeInputChange } from '@/ui/internal/code';
import { Ring } from '@/ui/internal/Ring';
import { Text } from '@/ui/Text';

/** A browser draws its own focus outline on an input. Only the preview needs this. */
const NO_BROWSER_OUTLINE = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as unknown as TextStyle) : null;

/** Long enough for a sheet to have arrived (as `Input`'s). */
const LATE_FOCUS_MS = 400;

export interface CodeInputProps {
  /** What is in the boxes: capitals and digits, no longer than `length`. */
  value: string;
  onChange: (value: string) => void;
  /** How many boxes: one a character. */
  length: number;
  /** Its name for screen readers. */
  accessibilityLabel: string;
  /** Draws the error outline on every box. */
  invalid?: boolean;
  editable?: boolean;
  autoFocus?: boolean;
  /** The keyboard's Go. */
  onSubmit?: () => void;
  /** Holds the focus outline on the next box, for stills. */
  held?: 'focus';
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * A code typed one character a box (an invite code). One field lies over the boxes, unseen, so the
 * keyboard, paste and backspace behave as in any field; the next box to fill takes the focus
 * outline.
 */
export function CodeInput({ value, onChange, length, accessibilityLabel, invalid = false, editable = true, autoFocus, onSubmit, held, testID, style }: CodeInputProps) {
  const styles = useStyles();
  const { colors, radius } = useTheme();
  const [focused, setFocused] = useState(false);
  const lit = focused || held === 'focus';
  const cursor = codeCursor(value, length);
  const input = useRef<ComponentRef<typeof TextInput> | null>(null);
  // As `Input`: on Android a field focused while its sheet arrives gets no keyboard, so it is focused once the sheet is up
  const late = Platform.OS === 'android' && Boolean(autoFocus);
  useEffect(() => {
    if (!late) return undefined;
    const timer = setTimeout(() => input.current?.focus(), LATE_FOCUS_MS);
    return () => clearTimeout(timer);
  }, [late]);

  return (
    <View style={[styles.row, style]}>
      {Array.from({ length }, (_, index) => {
        const on = lit && index === cursor;
        return (
          <View key={index} style={styles.box} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Ring color={invalid ? colors.signalLoss : on ? colors.focus : colors.lineSubtle} width={invalid || on ? 1.5 : 1} radius={radius.sm} />
            <Text style={styles.char}>{value[index] ?? ''}</Text>
          </View>
        );
      })}
      <TextInput
        ref={input}
        value={value}
        onChangeText={(typed) => onChange(codeInputChange(value, typed, length))}
        // The caret stays at the end: what is typed goes in the next box, backspace empties the last
        selection={{ start: value.length, end: value.length }}
        caretHidden
        editable={editable}
        autoFocus={late ? false : autoFocus}
        accessibilityLabel={accessibilityLabel}
        autoCapitalize="characters"
        autoComplete="off"
        autoCorrect={false}
        spellCheck={false}
        importantForAutofill="no"
        // No suggestions strip, whose half-typed words would arrive out of order
        keyboardType={Platform.OS === 'android' ? 'visible-password' : 'ascii-capable'}
        returnKeyType="go"
        onSubmitEditing={onSubmit}
        selectionColor="transparent"
        underlineColorAndroid="transparent"
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        testID={testID}
        style={[StyleSheet.absoluteFill, styles.input, NO_BROWSER_OUTLINE]}
      />
    </View>
  );
}

const useStyles = makeStyles(({ colors, radius, type }) => ({
  row: { flexDirection: 'row', gap: 8 },
  box: { flex: 1, height: 58, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm, backgroundColor: colors.bgSunken },
  char: { ...type.statL, lineHeight: 30, color: colors.textPrimary },
  // Over the boxes and unseen: it takes the taps, the keyboard and paste
  input: { padding: 0, color: 'transparent', backgroundColor: 'transparent', fontSize: 16, includeFontPadding: false },
}));
