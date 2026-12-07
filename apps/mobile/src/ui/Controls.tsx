import { useState, type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { makeStyles, useTheme } from '@/theme';
import { Icon } from '@/ui/Icon';
import { Press } from '@/ui/internal/Press';
import { Ring } from '@/ui/internal/Ring';
import { Group, Row } from '@/ui/Rows';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';

export interface SwitchProps {
  /** Written before the switch, and its name for screen readers. */
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

/** A labelled on/off switch: the whole line is pressed. */
export function Switch({ label, checked, onChange, disabled = false, testID, style }: SwitchProps) {
  const styles = useStyles();
  return (
    <Press
      onPress={() => onChange(!checked)}
      disabled={disabled}
      role="switch"
      label={label}
      state={{ checked }}
      testID={testID}
      style={[styles.switch, style]}
      disabledStyle={styles.disabled}
    >
      <Text variant="title">{label}</Text>
      <View style={[styles.track, checked && styles.trackOn]}>
        <View style={[styles.thumb, checked && styles.thumbOn]} />
      </View>
    </Press>
  );
}

/** One choice of a `Select`. */
export interface SelectOption<T extends string | number> {
  value: T;
  label: string;
  /** A line under the label in the list. */
  sub?: string;
  /** Before the label in the list: an art thumb, an avatar. */
  leading?: ReactNode;
  disabled?: boolean;
}

export interface SelectProps<T extends string | number> {
  /** Its name for screen readers, and the heading of the list. */
  label: string;
  options: readonly SelectOption<T>[];
  /** The chosen value, or null for none. */
  value: T | null | undefined;
  onChange: (value: T) => void;
  /** Shown in the box while nothing is chosen. */
  placeholder?: string;
  disabled?: boolean;
  /** Draws the error outline. */
  invalid?: boolean;
  testID?: string;
  /** The box. */
  style?: StyleProp<ViewStyle>;
}

/** A picker in the look of the input box: the chosen value and a chevron; a tap opens the choices in a sheet. */
export function Select<T extends string | number>({ label, options, value, onChange, placeholder, disabled = false, invalid = false, testID, style }: SelectProps<T>) {
  const styles = useStyles();
  const { colors, radius, size } = useTheme();
  const [open, setOpen] = useState(false);
  const chosen = options.find((option) => option.value === value);
  return (
    <>
      <Press
        onPress={() => setOpen(true)}
        disabled={disabled}
        label={chosen ? `${label}, ${chosen.label}` : label}
        state={{ expanded: open }}
        testID={testID}
        style={[styles.box, style]}
        disabledStyle={styles.disabled}
      >
        <Ring color={invalid ? colors.signalLoss : colors.lineSubtle} width={invalid ? 1.5 : 1} radius={radius.sm} />
        <Text color={chosen ? 'textPrimary' : 'textTertiary'} numberOfLines={1} style={styles.value}>
          {chosen?.label ?? placeholder ?? ''}
        </Text>
        <Icon name="chevron" size={size.iconS} color={colors.textTertiary} />
      </Press>
      <Sheet open={open} onClose={() => setOpen(false)} title={label}>
        <Group plain>
          {options.map((option) => (
            <Row
              key={option.value}
              flush
              leading={option.leading}
              title={option.label}
              sub={option.sub}
              disabled={option.disabled}
              trailing={option.value === value ? <Icon name="check" size={size.iconS} color={colors.accent} /> : undefined}
              accessibilityLabel={option.value === value ? `${option.label}, chosen` : option.label}
              onPress={() => {
                setOpen(false);
                onChange(option.value);
              }}
            />
          ))}
        </Group>
      </Sheet>
    </>
  );
}

const useStyles = makeStyles(({ colors, radius, size, space }) => ({
  switch: { minHeight: size.touch, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[3] },
  track: {
    width: 48,
    height: 28,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    backgroundColor: colors.bgSunken,
    padding: 2,
    justifyContent: 'center',
  },
  trackOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  thumb: { width: 22, height: 22, borderRadius: radius.full, backgroundColor: colors.textSecondary },
  thumbOn: { backgroundColor: colors.textInverse, transform: [{ translateX: 20 }] },
  disabled: { opacity: 0.38 },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 48,
    paddingHorizontal: 14,
    backgroundColor: colors.bgSunken,
    borderRadius: radius.sm,
  },
  value: { flex: 1, minWidth: 0 },
}));
