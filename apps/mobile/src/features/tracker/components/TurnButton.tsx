/**
 * The centre button while turn timers are on: a tap passes the turn, a hold opens the menu.
 * Its ring takes the colours of the seat whose turn it is and a white pointer aims at that
 * seat, so whose turn it is reads from any side of the table (Milo's turn timers, the hub).
 */
import { getSeatColor } from '@podpal/core';
import { RotateCw, X } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { TableCentre } from '@/features/tracker/components/TableGrid';

const SIZE = 76;
/** How long the centre button is held before the menu opens */
export const TURN_HOLD_MS = 500;
// The hold ring: radius 41 in an 88 box, as the design draws it
const RING_BOX = 88;
const RING_R = 41;
const RING_LENGTH = 2 * Math.PI * RING_R;

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export function TurnButton({
  position,
  pointer,
  label,
  onPass,
  onHold,
}: {
  /** The seat whose turn it is */
  position: number;
  /** Degrees clockwise from straight up to that seat (turnPointer) */
  pointer: number;
  label: string;
  onPass: () => void;
  onHold: () => void;
}) {
  const held = useSharedValue(0);
  const seat = getSeatColor(position);

  const ringProps = useAnimatedProps(() => ({ strokeDashoffset: RING_LENGTH * (1 - held.get()), strokeOpacity: held.get() > 0 ? 1 : 0 }));
  // The track shows only while the button is held
  const trackProps = useAnimatedProps(() => ({ strokeOpacity: held.get() > 0 ? 0.25 : 0 }));

  const pressIn = () => {
    held.set(0);
    held.set(withTiming(1, { duration: TURN_HOLD_MS, easing: Easing.linear }));
  };
  const pressOut = () => {
    cancelAnimation(held);
    held.set(0);
  };

  return (
    <TableCentre style={styles.layer}>
      <View style={styles.wrapper} pointerEvents="box-none">
        <View style={[styles.ring, { backgroundImage: `linear-gradient(135deg, ${seat.primary} 0%, ${seat.dark} 100%)` }]} pointerEvents="none" />
        <Pressable
          onPress={onPass}
          onLongPress={onHold}
          delayLongPress={TURN_HOLD_MS}
          onPressIn={pressIn}
          onPressOut={pressOut}
          accessibilityRole="button"
          accessibilityLabel={label}
          style={({ pressed }) => [styles.core, pressed && styles.pressed]}
        >
          <RotateCw color="#FFFFFF" size={30} strokeWidth={2.6} />
        </Pressable>
        <View style={[styles.pointer, { transform: [{ rotate: `${pointer}deg` }] }]} pointerEvents="none">
          <View style={styles.triangle} />
        </View>
        <Svg width={RING_BOX} height={RING_BOX} style={styles.hold} pointerEvents="none">
          <AnimatedCircle cx={RING_BOX / 2} cy={RING_BOX / 2} r={RING_R} fill="none" stroke="#FFFFFF" strokeWidth={5} animatedProps={trackProps} />
          <AnimatedCircle
            cx={RING_BOX / 2}
            cy={RING_BOX / 2}
            r={RING_R}
            fill="none"
            stroke="#FFFFFF"
            strokeWidth={5}
            strokeLinecap="round"
            strokeDasharray={`${RING_LENGTH} ${RING_LENGTH}`}
            animatedProps={ringProps}
          />
        </Svg>
      </View>
    </TableCentre>
  );
}

/** The centre button while a seat's menu is open: an X in that seat's colours that closes it */
export function SeatMenuClose({ position, onClose }: { position: number; onClose: () => void }) {
  const seat = getSeatColor(position);
  return (
    <TableCentre style={styles.layer}>
      <View style={styles.wrapper} pointerEvents="box-none">
        <View style={[styles.ring, { backgroundImage: `linear-gradient(135deg, ${seat.primary} 0%, ${seat.dark} 100%)` }]} pointerEvents="none" />
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" style={({ pressed }) => [styles.core, pressed && styles.pressed]}>
          <X color="#FFFFFF" size={30} strokeWidth={2.6} />
        </Pressable>
      </View>
    </TableCentre>
  );
}

const styles = StyleSheet.create({
  layer: { zIndex: 20 },
  wrapper: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    width: SIZE,
    height: SIZE,
    marginTop: -SIZE / 2,
    marginLeft: -SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: { position: 'absolute', width: SIZE, height: SIZE, borderRadius: SIZE / 2, boxShadow: '0 4px 12px rgba(0, 0, 0, 0.5)' },
  core: {
    width: SIZE - 12,
    height: SIZE - 12,
    borderRadius: (SIZE - 12) / 2,
    backgroundColor: '#16171b',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { transform: [{ scale: 0.94 }] },
  // A point at the button's middle, turned to the seat; the triangle sits 54 out along it
  pointer: { position: 'absolute', top: SIZE / 2, left: SIZE / 2, width: 0, height: 0 },
  triangle: {
    position: 'absolute',
    left: -9,
    top: -54,
    width: 0,
    height: 0,
    borderLeftWidth: 9,
    borderRightWidth: 9,
    borderBottomWidth: 12,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderBottomColor: '#FFFFFF',
  },
  // Starts at the top and fills clockwise
  hold: { position: 'absolute', top: -6, left: -6, transform: [{ rotate: '-90deg' }] },
});
