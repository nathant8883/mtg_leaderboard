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
} from 'react-native-reanimated';

import { trackerColors } from '@/features/tracker/components/primitives';
import { colors } from '@/features/tracker/liveGameTheme';

const SIZE = 76;

export type CenterTone = 'default' | 'ready' | 'roll' | 'commander';

const ringColor: Record<CenterTone, string> = {
  default: colors.primary,
  ready: colors.success,
  roll: trackerColors.gold,
  commander: trackerColors.red,
};

export function CenterButton({
  label,
  tone = 'default',
  disabled,
  onPress,
  children,
}: {
  label: string;
  tone?: CenterTone;
  disabled?: boolean;
  onPress: () => void;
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

  return (
    <View style={styles.wrapper} pointerEvents="box-none">
      <Animated.View style={[styles.glow, { backgroundColor: ringColor[tone] }, glowStyle]} pointerEvents="none" />
      <Pressable
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={label}
        style={({ pressed }) => [
          styles.button,
          { borderColor: ringColor[tone] },
          pressed && styles.pressed,
          disabled && styles.disabled,
        ]}
      >
        {children}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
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
    zIndex: 20,
  },
  glow: { position: 'absolute', width: SIZE, height: SIZE, borderRadius: SIZE / 2 },
  button: {
    width: SIZE - 6,
    height: SIZE - 6,
    borderRadius: SIZE / 2,
    borderWidth: 3,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { transform: [{ scale: 0.94 }] },
  disabled: { opacity: 0.6 },
});
