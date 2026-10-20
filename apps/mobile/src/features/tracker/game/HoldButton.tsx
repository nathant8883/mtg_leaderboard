/**
 * Press-and-hold +/- button (port of web's usePressAndHold).
 *
 * - Each button owns its own gesture, so several players can hold buttons on
 *   different seats at once: RNGH only lets gestures that share a pointer
 *   cancel each other.
 * - A tap fires one step on release; holding fires an accelerated step after
 *   `holdDelay` and every `repeatInterval` after that. Tap vs hold is decided
 *   only by whether the repeat fired.
 * - Un-stickable: release, cancel (e.g. the seat's swipe wins the pointer),
 *   disable and unmount all clear the timers.
 *
 * The manual gesture never activates, so it stays cancellable by the seat's
 * swipe pan; it is failed explicitly on release to close it out.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { GestureDetector, GestureStateManager, useManualGesture } from 'react-native-gesture-handler';

const DEFAULT_HOLD_DELAY = 500;
const DEFAULT_REPEAT_INTERVAL = 500;

interface Press {
  didHold: boolean;
  holdTimer: ReturnType<typeof setTimeout>;
  repeatTimer: ReturnType<typeof setInterval> | null;
}

export interface HoldButtonProps {
  /** `isHold` is false for a tap, true for each hold-repeat step */
  onStep: (isHold: boolean) => void;
  holdDelay?: number;
  repeatInterval?: number;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  activeStyle?: StyleProp<ViewStyle>;
  accessibilityLabel: string;
  children: ReactNode;
}

export function HoldButton({
  onStep,
  holdDelay = DEFAULT_HOLD_DELAY,
  repeatInterval = DEFAULT_REPEAT_INTERVAL,
  disabled = false,
  style,
  activeStyle,
  accessibilityLabel,
  children,
}: HoldButtonProps) {
  const [active, setActive] = useState(false);
  const press = useRef<Press | null>(null);
  const config = useRef({ onStep, holdDelay, repeatInterval });

  useEffect(() => {
    config.current = { onStep, holdDelay, repeatInterval };
  }, [onStep, holdDelay, repeatInterval]);

  const end = (fireTap: boolean) => {
    const current = press.current;
    if (!current) return;
    clearTimeout(current.holdTimer);
    if (current.repeatTimer !== null) clearInterval(current.repeatTimer);
    press.current = null;
    setActive(false);
    if (fireTap && !current.didHold) config.current.onStep(false);
  };

  const begin = () => {
    if (press.current) return;
    const next: Press = {
      didHold: false,
      repeatTimer: null,
      holdTimer: setTimeout(() => {
        next.didHold = true;
        config.current.onStep(true);
        next.repeatTimer = setInterval(() => config.current.onStep(true), config.current.repeatInterval);
      }, config.current.holdDelay),
    };
    press.current = next;
    setActive(true);
  };

  // Disabling (e.g. the player was just eliminated) or unmounting ends any press
  useEffect(() => {
    if (disabled) end(false);
    return () => end(false);
  }, [disabled]);

  const gesture = useManualGesture({
    enabled: !disabled,
    disableReanimated: true,
    runOnJS: true,
    onTouchesDown: () => begin(),
    onTouchesUp: (event) => {
      end(true);
      GestureStateManager.fail(event.handlerTag);
    },
    onTouchesCancel: () => end(false),
    onFinalize: () => end(false),
  });

  return (
    <GestureDetector gesture={gesture}>
      <View
        accessible
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityState={{ disabled }}
        accessibilityActions={[{ name: 'activate' }]}
        onAccessibilityAction={() => !disabled && onStep(false)}
        style={[style, active && activeStyle]}
      >
        {children}
      </View>
    </GestureDetector>
  );
}
