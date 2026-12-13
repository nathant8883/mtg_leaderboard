/**
 * Hold a seat to open its menu (Milo's seat menu; the website's startSeatHold): a finger kept
 * still on the seat's name or background for SEAT_HOLD_MS. A hold on its − or + stays a life
 * hold (the seat counts its pressed buttons and gives way), and a finger that moves further than
 * SEAT_HOLD_SLOP is a swipe, not a hold.
 *
 * A manual gesture that never activates, like HoldButton's: it takes nothing from the buttons
 * under it, and the seat's swipe still cancels it. It is failed on the thread the touch arrives
 * on at every release and every cancel (see HoldButton: left open on iOS, it holds every other
 * touch on the screen).
 */
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { GestureStateManager, useManualGesture } from 'react-native-gesture-handler';
import { useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

/** How long a seat is held before its menu opens */
export const SEAT_HOLD_MS = 500;
/** A hold that moves further than this is a swipe or a drag, not a hold */
export const SEAT_HOLD_SLOP = 10;

type ManualConfig = NonNullable<Parameters<typeof useManualGesture>[0]>;

/** `onOpen` undefined: the seat can't open its menu now */
export function useSeatHold(onOpen: (() => void) | undefined) {
  const enabled = onOpen !== undefined;
  const open = useRef(onOpen);
  useEffect(() => {
    open.current = onOpen;
  }, [onOpen]);

  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** The seat's − and + held right now */
  const buttons = useRef(0);

  const cancel = useCallback(() => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
  }, []);

  const start = useCallback(() => {
    if (timer.current !== null) return;
    timer.current = setTimeout(() => {
      timer.current = null;
      if (buttons.current === 0) open.current?.();
    }, SEAT_HOLD_MS);
  }, []);

  useEffect(() => {
    if (!enabled) cancel();
  }, [enabled, cancel]);
  useEffect(() => cancel, [cancel]);

  /** A − or + on the seat pressed or let go: a hold that started on it is the button's */
  const onButtonPress = useCallback(
    (pressed: boolean) => {
      buttons.current = Math.max(0, buttons.current + (pressed ? 1 : -1));
      if (pressed) cancel();
    },
    [cancel],
  );

  // Where the hold's finger came down, to tell a hold from a swipe
  const origin = useSharedValue({ id: -1, x: 0, y: 0 });

  // One config while the hold is on or off (see HoldButton)
  const config = useMemo<ManualConfig>(
    () => ({
      enabled,
      onTouchesDown: (event) => {
        'worklet';
        const touch = event.changedTouches[0];
        if (!touch || event.numberOfTouches > 1) return;
        origin.set({ id: touch.id, x: touch.absoluteX, y: touch.absoluteY });
        scheduleOnRN(start);
      },
      onTouchesMove: (event) => {
        'worklet';
        const from = origin.get();
        const touch = event.allTouches.find((t) => t.id === from.id);
        if (touch && Math.hypot(touch.absoluteX - from.x, touch.absoluteY - from.y) > SEAT_HOLD_SLOP) {
          scheduleOnRN(cancel);
          GestureStateManager.fail(event.handlerTag);
        }
      },
      onTouchesUp: (event) => {
        'worklet';
        scheduleOnRN(cancel);
        GestureStateManager.fail(event.handlerTag);
      },
      onTouchesCancel: (event) => {
        'worklet';
        scheduleOnRN(cancel);
        GestureStateManager.fail(event.handlerTag);
      },
      onFinalize: () => {
        'worklet';
        scheduleOnRN(cancel);
      },
    }),
    [enabled, start, cancel, origin],
  );
  const gesture = useManualGesture(config);

  return { gesture, onButtonPress };
}
