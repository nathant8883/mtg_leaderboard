/**
 * Pieces the tracker's own screens share (new game, seats, pickers, winner): what the kit
 * does not have yet, built from the same tokens. The live game uses none of them.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  AccessibilityInfo,
  BackHandler,
  Pressable,
  View,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { makeStyles, useTheme } from '@/theme';
import { Text } from '@/ui';

/** A six-digit token colour at an opacity, as rgba(): for scrims that run out into the page */
export function tint(color: string, opacity: number): string {
  const value = parseInt(color.replace('#', ''), 16);
  return `rgba(${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255}, ${opacity})`;
}

/** True while the device asks for less motion. Follows the setting as it changes. */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let live = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((value) => {
      if (live) setReduced(value);
    });
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => {
      live = false;
      subscription.remove();
    };
  }, []);
  return reduced;
}

/** A surface that can be pressed: it gives a little under a finger and shows keyboard focus. */
export function Tap({
  style,
  children,
  ...rest
}: Omit<PressableProps, 'style' | 'children'> & { style?: StyleProp<ViewStyle>; children?: ReactNode }) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      {...rest}
      onFocus={(event) => {
        const target = (event as { target?: { matches?: (selector: string) => boolean } }).target;
        setFocused(typeof target?.matches === 'function' ? target.matches(':focus-visible') : true);
      }}
      onBlur={() => setFocused(false)}
      style={({ pressed }) => [
        style,
        pressed && !rest.disabled && PRESSED,
        focused && { outlineColor: colors.focus, outlineStyle: 'solid', outlineWidth: 2, outlineOffset: 2 },
      ]}
    >
      {children}
    </Pressable>
  );
}

const PRESSED: ViewStyle = { transform: [{ scale: 0.98 }] };

/** A hairline round the inside of a box, taking no room in it. The parent sets the shape. */
export function Edge({ radius, strong = false }: { radius: number; strong?: boolean }) {
  const { colors } = useTheme();
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        borderWidth: 1,
        borderRadius: radius,
        borderColor: strong ? colors.lineStrong : colors.lineSubtle,
      }}
    />
  );
}

/** A labelled on/off switch. */
export function Switch({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  const styles = useStyles();
  return (
    <Pressable
      onPress={() => onChange(!value)}
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value, disabled }}
      aria-checked={value}
      style={styles.switch}
    >
      <Text variant="title">{label}</Text>
      <View style={[styles.track, value && styles.trackOn]}>
        <View style={[styles.thumb, value && styles.thumbOn]} />
      </View>
    </Pressable>
  );
}

/** The device's back button does what a layer's own way back does. The layer opened last hears it first. */
export function useHardwareBack(onBack: (() => void) | undefined): void {
  const latest = useRef(onBack);
  useEffect(() => {
    latest.current = onBack;
  });
  const has = !!onBack;
  useEffect(() => {
    if (!has) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      latest.current?.();
      return true;
    });
    return () => sub.remove();
  }, [has]);
}

/** Two answers side by side at the foot of a card. Give each child `style={{ flex: 1 }}`. */
export function Answers({ children }: { children: ReactNode }) {
  const styles = useStyles();
  return <View style={styles.answers}>{children}</View>;
}

const useStyles = makeStyles(({ colors, radius, size, space }) => ({
  fill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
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
  answers: { flexDirection: 'row', gap: 10 },
}));
