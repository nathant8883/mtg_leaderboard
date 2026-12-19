/** The round button in the middle of the table (menu, roll, GO, exit commander damage) */
import { useEffect, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { trackerColors } from '@/features/tracker/components/primitives';
import { TableCentre } from '@/features/tracker/components/TableGrid';
import { colors } from '@/features/tracker/liveGameTheme';

const SIZE = 76;
/** The web's button inside its 76 wrapper */
const BUTTON = 68;

export type CenterTone = 'default' | 'ready' | 'roll' | 'commander';

const ringColor: Record<CenterTone, string> = {
  default: colors.primary,
  ready: '#10b981',
  roll: trackerColors.gold,
  commander: trackerColors.red,
};

// The ring and the face inside it, as the web tracker's centre button has them
const ringGradient: Record<CenterTone, string> = {
  default: 'linear-gradient(135deg, #8fd3f4 0%, #667eea 50%, #c471ed 100%)',
  ready: 'linear-gradient(135deg, #34d399 0%, #10b981 50%, #059669 100%)',
  roll: 'linear-gradient(135deg, #FFD700 0%, #FFA500 50%, #FF8C00 100%)',
  commander: 'linear-gradient(135deg, #ef4444 0%, #dc2626 50%, #b91c1c 100%)',
};
const faceGradient: Record<CenterTone, string> = {
  default: 'linear-gradient(145deg, rgba(5, 5, 5, 0.98), rgba(0, 0, 0, 0.98))',
  ready: 'linear-gradient(145deg, rgba(16, 50, 38, 0.95), rgba(6, 40, 30, 0.95))',
  roll: 'linear-gradient(145deg, rgba(5, 5, 5, 0.98), rgba(0, 0, 0, 0.98))',
  commander: 'linear-gradient(145deg, rgba(40, 10, 10, 0.95), rgba(30, 5, 5, 0.95))',
};

export function CenterButton({
  label,
  tone = 'default',
  disabled,
  onPress,
  turn,
  children,
}: {
  label: string;
  tone?: CenterTone;
  disabled?: boolean;
  onPress: () => void;
  /** Degrees the button is turned: the menu's opening spin */
  turn?: SharedValue<number>;
  children: ReactNode;
}) {
  const glow = useSharedValue(1);
  const breathing = tone !== 'default';

  useEffect(() => {
    if (breathing) {
      glow.set(withRepeat(withSequence(withTiming(1.12, { duration: 900 }), withTiming(1, { duration: 900 })), -1));
    } else {
      cancelAnimation(glow);
      glow.set(1);
    }
  }, [breathing, glow]);

  const glowStyle = useAnimatedStyle(() => ({
    transform: [{ scale: glow.get() }],
    opacity: 2 - glow.get() * 1.4,
  }));
  const spinStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn ? turn.get() : 0}deg` }] }));

  return (
    <TableCentre style={styles.layer}>
      <View style={styles.wrapper} pointerEvents="box-none">
        <Animated.View style={[styles.glow, { backgroundColor: ringColor[tone] }, glowStyle]} pointerEvents="none" />
        <View style={styles.edge} pointerEvents="none" />
        <Animated.View style={spinStyle}>
          <Pressable
            onPress={onPress}
            disabled={disabled}
            accessibilityRole="button"
            accessibilityLabel={label}
            style={({ pressed }) => [styles.button, { backgroundImage: ringGradient[tone] }, pressed && styles.pressed, disabled && styles.disabled]}
          >
            <View style={[styles.face, { backgroundImage: faceGradient[tone] }]} pointerEvents="none" />
            {/* Its own view so the icon draws over the face in a browser too */}
            <View pointerEvents="none">{children}</View>
          </Pressable>
        </Animated.View>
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
  glow: { position: 'absolute', width: SIZE, height: SIZE, borderRadius: SIZE / 2 },
  // The web's 2px dark edge round the ring
  edge: { position: 'absolute', width: BUTTON + 4, height: BUTTON + 4, borderRadius: (BUTTON + 4) / 2, backgroundColor: 'rgba(0, 0, 0, 0.35)' },
  button: {
    width: BUTTON,
    height: BUTTON,
    borderRadius: BUTTON / 2,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 4px 12px rgba(0, 0, 0, 0.5)',
  },
  // The black face inside a 4px ring, with a faint light edge. (An inset shadow drew the edge until
  // it held the phone up for a third of a second the first time a game opened.)
  face: {
    position: 'absolute',
    top: 4,
    left: 4,
    right: 4,
    bottom: 4,
    borderRadius: BUTTON / 2,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  pressed: { transform: [{ scale: 0.94 }] },
  disabled: { opacity: 0.6 },
});
