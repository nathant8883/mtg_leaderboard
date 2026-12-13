/**
 * Press-and-hold +/- button (port of web's usePressAndHold).
 *
 * - Each button owns its own gesture, so several players can hold buttons on
 *   different seats at once: RNGH only lets gestures that share a pointer
 *   cancel each other.
 * - A tap fires one step on release; holding fires an accelerated step after
 *   `holdDelay` and every `repeatInterval` after that (holdPress.ts).
 * - Un-stickable: release, cancel (e.g. the seat's swipe wins the pointer),
 *   disable and unmount all end the press.
 *
 * The manual gesture never activates, so it stays cancellable by the seat's
 * swipe pan. It does not finish by itself when the finger lifts, so each
 * release fails it. That happens in the touch callback, on the thread the
 * touch arrives on, so the gesture is finished before the next touch can
 * land: failed from the JS thread, the request crossed back late and failed
 * the press that had started meanwhile, and a quick second tap was lost.
 *
 * The gesture's config is one object from draw to draw. The library sends a
 * changed config to the native gesture from the JS thread, which clears it
 * and fills it in again while touches keep arriving on theirs: a touch that
 * lands in between is not reported, or is reported to the JS thread instead.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { GestureDetector, GestureStateManager, useManualGesture } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';

import { createHoldPress, type HoldPress, type PressSignal } from '@/features/tracker/game/holdPress';

type ManualConfig = NonNullable<Parameters<typeof useManualGesture>[0]>;

const DEFAULT_HOLD_DELAY = 500;
const DEFAULT_REPEAT_INTERVAL = 500;

export interface HoldButtonProps {
  /** `isHold` is false for a tap, true for each hold-repeat step */
  onStep: (isHold: boolean) => void;
  holdDelay?: number;
  repeatInterval?: number;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  activeStyle?: StyleProp<ViewStyle>;
  accessibilityLabel: string;
  /** Told when a press starts and ends, so the seat knows a button is held */
  onPressChange?: (pressed: boolean) => void;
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
  onPressChange,
  children,
}: HoldButtonProps) {
  const [active, setActive] = useState(false);
  const config = useRef({ onStep, holdDelay, repeatInterval, onPressChange });

  useEffect(() => {
    config.current = { onStep, holdDelay, repeatInterval, onPressChange };
  }, [onStep, holdDelay, repeatInterval, onPressChange]);

  const press = useRef<HoldPress | null>(null);

  // The touch callbacks run where touches arrive and pass each one on to here, in order.
  // Kept the same from render to render, so the callbacks are never swapped mid-press.
  const signal = useCallback((next: PressSignal) => {
    press.current ??= createHoldPress({
      onStep: (isHold) => config.current.onStep(isHold),
      onActive: (pressed) => {
        setActive(pressed);
        config.current.onPressChange?.(pressed);
      },
      holdDelay: () => config.current.holdDelay,
      repeatInterval: () => config.current.repeatInterval,
    });
    press.current.signal(next);
  }, []);

  // Disabling (e.g. the player was just eliminated) or unmounting ends any press
  useEffect(() => {
    if (disabled) press.current?.signal('cancel');
    return () => press.current?.signal('cancel');
  }, [disabled]);

  // One config for as long as the button is enabled. A new one on every draw would be sent to
  // the gesture again each time the pressed look changes, and while it is being applied a
  // touch is not reported at all.
  const gestureConfig = useMemo<ManualConfig>(
    () => ({
      enabled: !disabled,
      onTouchesDown: () => {
        'worklet';
        scheduleOnRN(signal, 'down');
      },
      onTouchesUp: (event) => {
        'worklet';
        // The release goes first: failing reports a finalize, which must come after it
        scheduleOnRN(signal, 'up');
        GestureStateManager.fail(event.handlerTag);
      },
      onTouchesCancel: (event) => {
        'worklet';
        scheduleOnRN(signal, 'cancel');
        // The phone took the touch (a swipe home or down from the top). Left open, the gesture
        // holds every other touch on the screen until something else resets it.
        GestureStateManager.fail(event.handlerTag);
      },
      onFinalize: () => {
        'worklet';
        scheduleOnRN(signal, 'cancel');
      },
    }),
    [disabled, signal],
  );
  const gesture = useManualGesture(gestureConfig);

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
