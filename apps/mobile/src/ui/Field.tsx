import { useEffect, useRef, useState, type ComponentRef, type ReactNode, type Ref } from 'react';
import { Platform, TextInput, View, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native';

import { makeStyles, useTheme } from '@/theme';
import { Icon, type IconName } from '@/ui/Icon';
import { Ring } from '@/ui/internal/Ring';
import { Text } from '@/ui/Text';

/** A browser draws its own focus outline on an input, whatever its width is set to. Only the preview needs this. */
const NO_BROWSER_OUTLINE = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as unknown as TextStyle) : null;

export interface InputProps extends Omit<TextInputProps, 'style'> {
  ref?: Ref<ComponentRef<typeof TextInput>>;
  /** A leading icon. */
  icon?: IconName;
  /** At the end of the box: a spinner, an arrow, a clear button. */
  trailing?: ReactNode;
  /** Draws the error outline. */
  invalid?: boolean;
  /** Holds the focus outline, for stills. */
  held?: 'focus';
  /** The box. */
  style?: StyleProp<ViewStyle>;
  /** The text inside it. */
  inputStyle?: StyleProp<TextStyle>;
}

/** Long enough for a sheet or a pushed page to have arrived. */
const LATE_FOCUS_MS = 400;

/** The input in its box, without a label (search bars, the invite code). Give it an `accessibilityLabel`. */
export function Input({ ref, icon, trailing, invalid = false, held, style, inputStyle, onFocus, onBlur, autoFocus, ...rest }: InputProps) {
  const styles = useStyles();
  const { colors, radius, size } = useTheme();
  const [focused, setFocused] = useState(false);
  const lit = focused || held === 'focus';
  const input = useRef<ComponentRef<typeof TextInput> | null>(null);
  // Android gives a field that is focused as it mounts the focus but no keyboard while its sheet or page is
  // still arriving. Focused once that has settled, the keyboard comes up with it.
  const late = Platform.OS === 'android' && Boolean(autoFocus);
  useEffect(() => {
    if (!late) return undefined;
    const timer = setTimeout(() => input.current?.focus(), LATE_FOCUS_MS);
    return () => clearTimeout(timer);
  }, [late]);
  return (
    <View style={[styles.box, style]}>
      <Ring color={invalid ? colors.signalLoss : lit ? colors.focus : colors.lineSubtle} width={invalid || lit ? 1.5 : 1} radius={radius.sm} />
      {icon ? <Icon name={icon} size={size.iconS} color={colors.textTertiary} /> : null}
      <TextInput
        ref={(node) => {
          input.current = node;
          if (typeof ref === 'function') ref(node);
          else if (ref) ref.current = node;
        }}
        autoFocus={late ? false : autoFocus}
        placeholderTextColor={colors.textTertiary}
        selectionColor={colors.focus}
        cursorColor={colors.focus}
        selectionHandleColor={colors.focus}
        underlineColorAndroid="transparent"
        {...rest}
        onFocus={(event) => {
          setFocused(true);
          onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          onBlur?.(event);
        }}
        style={[styles.input, NO_BROWSER_OUTLINE, inputStyle]}
      />
      {trailing}
    </View>
  );
}

export interface FieldProps {
  label: string;
  /** The message under the control. */
  error?: string | null;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}

/** A label and an error around a control of your own. */
export function Field({ label, error, children, style }: FieldProps) {
  const styles = useStyles();
  return (
    <View style={[styles.field, style]}>
      <Text variant="label" color="textSecondary">
        {label}
      </Text>
      {children}
      {error ? (
        <Text variant="caption" color="signalLoss" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

export interface TextFieldProps extends InputProps {
  label: string;
  /** The message under the input; also draws the error outline. */
  error?: string | null;
  /** The whole field: label, box and message. `style` is the box. */
  fieldStyle?: StyleProp<ViewStyle>;
}

/** A labelled text input with its error. */
export function TextField({ label, error, fieldStyle, invalid, accessibilityLabel, ...input }: TextFieldProps) {
  return (
    <Field label={label} error={error} style={fieldStyle}>
      <Input {...input} invalid={invalid ?? !!error} accessibilityLabel={accessibilityLabel ?? label} />
    </Field>
  );
}

export type TextareaProps = InputProps;

/** A text area in the input's look: several lines, 88 high, starting at the top. Put it in a `Field` for a written label. */
export function Textarea({ style, inputStyle, ...input }: TextareaProps) {
  const styles = useStyles();
  return <Input multiline {...input} style={[styles.area, style]} inputStyle={[styles.areaText, inputStyle]} />;
}

const useStyles = makeStyles(({ colors, radius, space, type }) => ({
  field: { gap: 6 },
  area: { height: 88, alignItems: 'flex-start', paddingVertical: space[3] },
  areaText: { textAlignVertical: 'top' },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 48,
    paddingHorizontal: 14,
    backgroundColor: colors.bgSunken,
    borderRadius: radius.sm,
  },
  input: {
    flex: 1,
    alignSelf: 'stretch',
    minWidth: 0,
    padding: 0,
    fontFamily: type.body.fontFamily,
    fontSize: type.body.fontSize,
    color: colors.textPrimary,
    includeFontPadding: false,
    outlineWidth: 0,
  },
}));
