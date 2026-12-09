/**
 * The clock that runs an event's scene on the phone. Each frame is worked out on the JS thread
 * from @podpal/core (a pure function of t) and handed to the UI thread in one shared value, which
 * every card, row and label reads in its animated style: the same frames as web, at the same
 * moments.
 */
import { sceneStage, type SceneStage } from '@podpal/core';
import { useEffect, useMemo, useRef } from 'react';
import { useWindowDimensions } from 'react-native';
import { useSharedValue, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** The phone's screen as a scene's stage, clear of the status bar and the home indicator */
export function useSceneStage(): SceneStage {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  return useMemo(() => sceneStage('phone', width, height, insets.top, insets.bottom), [width, height, insets.top, insets.bottom]);
}

/**
 * Runs a scene: `frameAt(t)` every frame from the moment it mounts until `length`, where the last
 * frame holds; `onDone` is called `hold` ms after that. `onFrame` sees each frame on the JS thread,
 * for the words that change as it plays. A new `frameAt` (fresh event data) draws the frame of
 * the moment again without restarting the clock.
 */
export function useSceneFrame<F>(
  frameAt: (t: number) => F,
  length: number,
  options: { onDone?: () => void; onFrame?: (frame: F) => void; hold?: number } = {},
): SharedValue<F> {
  const { onDone, onFrame, hold = 1500 } = options;
  const frame = useSharedValue<F>(frameAt(0));
  const frameAtRef = useRef(frameAt);
  const onFrameRef = useRef(onFrame);
  const doneRef = useRef(onDone);
  const lengthRef = useRef(length);
  const timeRef = useRef(0);

  useEffect(() => {
    frameAtRef.current = frameAt;
    onFrameRef.current = onFrame;
    doneRef.current = onDone;
    lengthRef.current = length;
    const next = frameAt(timeRef.current);
    frame.set(next);
    onFrame?.(next);
  }, [frameAt, onFrame, onDone, length, frame]);

  useEffect(() => {
    const start = performance.now();
    let request = 0;
    const draw = () => {
      const t = Math.min(performance.now() - start, lengthRef.current);
      timeRef.current = t;
      const next = frameAtRef.current(t);
      frame.set(next);
      onFrameRef.current?.(next);
      if (t < lengthRef.current) request = requestAnimationFrame(draw);
    };
    request = requestAnimationFrame(draw);
    const timer = setTimeout(() => doneRef.current?.(), lengthRef.current + hold);
    return () => {
      cancelAnimationFrame(request);
      clearTimeout(timer);
    };
  }, [frame, hold]);

  return frame;
}
