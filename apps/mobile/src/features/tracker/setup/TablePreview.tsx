import { PREVIEW_REDRAW_MS, previewSeatFrame, previewTable, seatRects, type Facing } from '@podpal/core';
import { useLayoutEffect, useState, type ReactNode } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated';

import { Edge, useReducedMotion } from '@/features/tracker/parts';
import { makeStyles, useTheme } from '@/theme';
import { Text } from '@/ui';

/** A phone on its side: the shape of the table the game is played on */
const TABLE_RATIO = 844 / 390;
const PADDING = 8;
const GAP = 6;

interface SeatFrame {
  opacity: number;
  scale: number;
}

const SETTLED: SeatFrame = { opacity: 1, scale: 1 };

/**
 * The table a game started from New game will have: one panel per seat, the life total in
 * each turned the way its player reads it. It redraws when the table changes shape (each
 * seat fades and scales in, a little after the one before); a new life total just appears.
 * It takes as much of the room it is given as its shape allows.
 */
export function TablePreview({ playerCount, life, facing }: { playerCount: number; life: number; facing: Facing }) {
  const styles = useStyles();
  const { radius } = useTheme();
  const still = useReducedMotion();
  const [room, setRoom] = useState<{ width: number; height: number } | null>(null);
  const table = previewTable(playerCount, facing);
  /** Where each seat is in its redraw, by its place in the table */
  const frames = useSharedValue<SeatFrame[]>([]);

  useLayoutEffect(() => {
    if (still) {
      frames.set([]);
      return;
    }
    const started = performance.now();
    let frame = 0;
    const draw = (now: number) => {
      const elapsed = now - started;
      if (elapsed >= PREVIEW_REDRAW_MS) {
        frames.set([]);
        return;
      }
      frames.set(table.seats.map((_, index) => previewSeatFrame(elapsed, index)));
      frame = requestAnimationFrame(draw);
    };
    // The first frame is drawn before the new table is ever painted whole
    draw(started);
    return () => {
      cancelAnimationFrame(frame);
      frames.set([]);
    };
    // The redraw belongs to the table's shape, not to each render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playerCount, facing, still]);

  const measure = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setRoom((prev) => (prev && prev.width === width && prev.height === height ? prev : { width, height }));
  };

  const width = room ? Math.min(room.width, room.height * TABLE_RATIO) : 0;
  const height = width / TABLE_RATIO;
  const rects = seatRects(table.columns, table.seats, Math.max(0, width - 2 * PADDING), Math.max(0, height - 2 * PADDING), GAP);
  // 18% of the table's depth, as the web draws it, between 16 and 32
  const figure = Math.round(Math.min(32, Math.max(16, (height - 2 * PADDING) * 0.18)));

  return (
    <View style={styles.room} onLayout={measure}>
      {room && width > 0 ? (
        <View
          style={[styles.felt, { width, height }]}
          accessible
          accessibilityRole="image"
          accessibilityLabel={`${playerCount} players, ${life} life`}
        >
          <Edge radius={radius.sheet} />
          {table.seats.map((seat, index) => (
            <PreviewSeat
              key={`${playerCount}-${facing}-${seat.position}`}
              index={index}
              frames={frames}
              style={{
                left: PADDING + rects[index].x,
                top: PADDING + rects[index].y,
                width: rects[index].width,
                height: rects[index].height,
              }}
            >
              <Text
                style={[styles.life, { fontSize: figure, lineHeight: figure, transform: [{ rotate: `${seat.rotation}deg` }] }]}
                accessible={false}
              >
                {life}
              </Text>
            </PreviewSeat>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function PreviewSeat({
  index,
  frames,
  style,
  children,
}: {
  index: number;
  frames: SharedValue<SeatFrame[]>;
  style: { left: number; top: number; width: number; height: number };
  children: ReactNode;
}) {
  const styles = useStyles();
  const { radius } = useTheme();
  const animated = useAnimatedStyle(() => {
    const frame = frames.get()[index] ?? SETTLED;
    return { opacity: frame.opacity, transform: [{ scale: frame.scale }] };
  });
  return (
    <Animated.View style={[styles.seat, style, animated]}>
      <Edge radius={radius.md} />
      {children}
    </Animated.View>
  );
}

const useStyles = makeStyles(({ colors, radius, type }) => ({
  room: { flex: 1, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  felt: { borderRadius: radius.sheet, backgroundColor: colors.bgSunken },
  seat: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderRadius: radius.md,
    backgroundColor: colors.bgRaised,
  },
  life: { fontFamily: type.displayM.fontFamily, letterSpacing: -0.5, color: colors.textPrimary, fontVariant: ['lining-nums'] },
}));
