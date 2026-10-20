import { getSeatColor } from '@podpal/core';
import { useId } from 'react';
import { StyleSheet } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

/** The seat's diagonal gradient (seat colors from core), filling its parent */
export function SeatBackground({ position, radius = 16 }: { position: number; radius?: number }) {
  const id = `seat-${useId().replace(/:/g, '')}`;
  const seat = getSeatColor(position);
  return (
    <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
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
