/**
 * Browser preview only: the same gradient as SeatBackground.tsx. A browser draws an <svg> pinned
 * to its parent's edges at its default 300 by 150 unless it is given a size, so this one says
 * 100% both ways. Android and iOS never load this file.
 */
import { getSeatColor } from '@podpal/core';
import { useId } from 'react';
import { StyleSheet } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

export function SeatBackground({ position, radius = 16 }: { position: number; radius?: number }) {
  const id = `seat-${useId().replace(/:/g, '')}`;
  const seat = getSeatColor(position);
  return (
    <Svg width="100%" height="100%" style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={seat.primary} />
          <Stop offset="1" stopColor={seat.dark} />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width="100%" height="100%" rx={radius} ry={radius} fill={`url(#${id})`} />
    </Svg>
  );
}
