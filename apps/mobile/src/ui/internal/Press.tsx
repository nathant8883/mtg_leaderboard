import { router, type Href } from 'expo-router';
import { useState, type ReactNode } from 'react';
import {
  Pressable,
  View,
  type AccessibilityRole,
  type AccessibilityState,
  type GestureResponderEvent,
  type Insets,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { useTheme } from '@/theme';
import { easeStandard, useReducedMotion } from '@/ui/internal/motion';

/** What makes a kit component pressable. With none of them it is plain content. */
export interface PressTarget {
  onPress?: (event: GestureResponderEvent) => void;
  onLongPress?: (event: GestureResponderEvent) => void;
  /** A route, as expo-router takes it: pushed on a tap. */
  href?: Href;
  disabled?: boolean;
}

/** Holds a control in a state, for stills and galleries. */
export type HeldState = 'pressed' | 'focus';

export interface PressProps extends PressTarget {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Added while a finger is down. */
  pressedStyle?: StyleProp<ViewStyle>;
  /** Added while disabled. */
  disabledStyle?: StyleProp<ViewStyle>;
  /** How far it shrinks under a finger: 0.98 for buttons and tiles, 1 for rows. */
  scale?: number;
  held?: HeldState;
  /** Where the focus ring is drawn. Rows and segments keep it inside their box. */
  focusRing?: 'outside' | 'inside';
  /** Role when it can be pressed. Default: link with `href`, otherwise button. */
  role?: AccessibilityRole;
  /** Role when it cannot be pressed. */
  plainRole?: AccessibilityRole;
  label?: string;
  state?: AccessibilityState;
  hitSlop?: number | Insets;
  testID?: string;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** True when focus arrived by keyboard. A device has no pointer focus, so it is always true there. */
function focusIsVisible(event: unknown): boolean {
  const target = (event as { target?: { matches?: (selector: string) => boolean } } | null)?.target;
  return typeof target?.matches === 'function' ? target.matches(':focus-visible') : true;
}

/**
 * The kit's pressable: press feedback (scale over the tap duration, off with reduced
 * motion), a focus ring, a route or a handler. Renders a plain View when there is
 * nothing to press.
 */
export function Press({
  onPress,
  onLongPress,
  href,
  disabled = false,
  children,
  style,
  pressedStyle,
  disabledStyle,
  scale = 1,
  held,
  focusRing = 'outside',
  role,
  plainRole,
  label,
  state,
  hitSlop,
  testID,
}: PressProps) {
  const { colors, motion } = useTheme();
  const reduced = useReducedMotion();
  const [pressed, setPressed] = useState(false);
  const [focused, setFocused] = useState(false);
  const down = useSharedValue(0);

  const shrink = !reduced && scale !== 1;
  const heldDown = held === 'pressed';
  const animated = useAnimatedStyle(() => ({
    transform: [{ scale: shrink ? 1 + (scale - 1) * (heldDown ? 1 : down.get()) : 1 }],
  }));

  if (!onPress && !onLongPress && !href) {
    return (
      <View style={[style, disabled && disabledStyle]} accessibilityRole={plainRole} accessibilityLabel={label} accessible={label ? true : undefined} testID={testID}>
        {children}
      </View>
    );
  }

  const ring: ViewStyle | false = (focused || held === 'focus') && {
    outlineColor: colors.focus,
    outlineStyle: 'solid',
    outlineWidth: 2,
    outlineOffset: focusRing === 'inside' ? -2 : 2,
  };

  return (
    <AnimatedPressable
      onPress={(event) => {
        onPress?.(event);
        // With the tab's first page under it, when the link opens a tab that has not been looked at yet
        if (href) router.push(href, { withAnchor: true });
      }}
      onLongPress={onLongPress}
      onPressIn={() => {
        setPressed(true);
        down.set(withTiming(1, { duration: motion.tap, easing: easeStandard }));
      }}
      onPressOut={() => {
        setPressed(false);
        down.set(withTiming(0, { duration: motion.tap, easing: easeStandard }));
      }}
      onFocus={(event) => setFocused(focusIsVisible(event))}
      onBlur={() => setFocused(false)}
      disabled={disabled}
      hitSlop={hitSlop}
      testID={testID}
      accessibilityRole={role ?? (href && !onPress ? 'link' : 'button')}
      accessibilityLabel={label}
      accessibilityState={{ ...state, disabled }}
      // The same state as ARIA, which is all a browser reads
      aria-selected={state?.selected}
      aria-checked={state?.checked}
      aria-expanded={state?.expanded}
      style={[style, (pressed || heldDown) && !disabled && pressedStyle, disabled && disabledStyle, ring, animated]}
    >
      {children}
    </AnimatedPressable>
  );
}
