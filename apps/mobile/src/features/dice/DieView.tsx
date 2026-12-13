/**
 * A die drawn by core (drawDie) on Skia: in the live game over a rolling seat, and in Customize.
 * `frame` says what to draw at a moment; while `playing`, it is drawn every frame. The drawing
 * runs in JS, as core's dice do, and each frame is handed to the UI thread as a picture.
 */
import { drawDie, type DieFrame } from '@podpal/core';
import { Canvas, Picture, Skia, createPicture, type SkPicture } from '@shopify/react-native-skia';
import { useEffect, useRef } from 'react';
import { PixelRatio, type StyleProp, type ViewStyle } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';

import { useDiceFonts } from './diceFonts';
import { SkiaPen } from './skiaPen';

const EMPTY = createPicture(() => {});

export function DieView({
  width,
  height,
  frame,
  playing,
  style,
}: {
  width: number;
  height: number;
  /** What to draw at `now` (epoch ms); null draws nothing */
  frame: (now: number) => DieFrame | null;
  playing: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const fonts = useDiceFonts();
  const picture = useSharedValue<SkPicture>(EMPTY);
  const latest = useRef(frame);
  useEffect(() => {
    latest.current = frame;
  });

  useEffect(() => {
    if (!fonts || width <= 0 || height <= 0) return;
    const ratio = PixelRatio.get();
    const draw = () => {
      const f = latest.current(Date.now());
      const recorder = Skia.PictureRecorder();
      const canvas = recorder.beginRecording(Skia.XYWHRect(0, 0, width, height));
      if (f) drawDie(new SkiaPen(Skia, canvas, fonts, ratio), f);
      picture.set(recorder.finishRecordingAsPicture());
    };
    draw();
    if (!playing) return;
    let id = requestAnimationFrame(function tick() {
      draw();
      id = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(id);
  }, [fonts, width, height, playing, picture, frame]);

  if (width <= 0 || height <= 0) return null;
  return (
    <Canvas style={[{ width, height }, style]} pointerEvents="none">
      <Picture picture={picture} />
    </Canvas>
  );
}
