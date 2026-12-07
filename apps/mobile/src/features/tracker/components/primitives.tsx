/**
 * Tracker-only building blocks. Overlays are plain absolutely positioned views
 * (not RN Modal) so they follow the locked landscape orientation, and they can
 * be turned to face the seat they are for.
 */
import { isSideways, type SeatRotation } from '@podpal/core';
import { X } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type TextStyle,
  type ViewProps,
  type ViewStyle,
} from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

import { sidewaysBox } from '@/features/tracker/layout';
import { colors, fontSizes, radii, spacing } from '@/features/tracker/liveGameTheme';

export const trackerColors = {
  backdrop: 'rgba(0, 0, 0, 0.8)',
  panel: colors.surface,
  panelBorder: colors.border,
  raised: '#2C2E33',
  raisedBorder: '#3C3E43',
  gold: '#FFD700',
  goldDeep: '#FFA500',
  red: '#EF4444',
  amber: '#FBBF24',
  grey: '#6B7280',
} as const;

export const ROTATED: ViewStyle = { transform: [{ rotate: '180deg' }] };

/** Absolutely fill the parent (RN 0.88 dropped StyleSheet.absoluteFillObject) */
export const FILL = { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 } as const;

/**
 * A box whose content reads upright for the player it is turned to: 0 from
 * the near long side of the phone, 180 from the far one, 90 and -90 from the
 * short sides. `style` places the box; `contentStyle` lays its content out in
 * the player's own frame.
 *
 * A half turn spins the box where it stands. A quarter turn would squeeze
 * content laid out for the box as it stands on the screen, so there the box
 * is measured and its content laid out the other way round (as wide as the
 * box is tall), then turned about the middle.
 */
export function Turned({
  rotation,
  style,
  contentStyle,
  pointerEvents,
  children,
}: {
  rotation: SeatRotation;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  pointerEvents?: ViewProps['pointerEvents'];
  children?: ReactNode;
}) {
  const [box, setBox] = useState<{ width: number; height: number } | null>(null);

  if (!isSideways(rotation)) {
    return (
      <View style={[style, contentStyle, rotation === 180 && ROTATED]} pointerEvents={pointerEvents}>
        {children}
      </View>
    );
  }

  const measure = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setBox((prev) => (prev && prev.width === width && prev.height === height ? prev : { width, height }));
  };
  return (
    <View style={style} pointerEvents={pointerEvents} onLayout={measure}>
      {box ? (
        <View
          style={[
            contentStyle,
            styles.sideways,
            sidewaysBox(box.width, box.height),
            { transform: [{ rotate: `${rotation}deg` }] },
          ]}
          pointerEvents={pointerEvents}
        >
          {children}
        </View>
      ) : null}
    </View>
  );
}

export function Overlay({
  children,
  onDismiss,
  rotation = 0,
  panelStyle,
  fill = false,
}: {
  children: ReactNode;
  /** Tapping the backdrop calls this; omit to make the overlay modal */
  onDismiss?: () => void;
  /** Face the seat it is for */
  rotation?: SeatRotation;
  panelStyle?: StyleProp<ViewStyle>;
  /** Full-screen content instead of a centred panel */
  fill?: boolean;
}) {
  return (
    <Animated.View entering={FadeIn.duration(150)} exiting={FadeOut.duration(150)} style={styles.overlay}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onDismiss} accessible={false} />
      <Turned rotation={rotation} style={styles.fill} contentStyle={fill ? undefined : styles.center} pointerEvents="box-none">
        {fill ? children : <View style={[styles.panel, panelStyle]}>{children}</View>}
      </Turned>
    </Animated.View>
  );
}

type Tone = 'primary' | 'secondary' | 'danger' | 'success' | 'gold';

export function PillButton({
  label,
  onPress,
  tone = 'secondary',
  disabled,
  icon,
  style,
  accessibilityLabel,
}: {
  label?: string;
  /** Required when there is no visible label */
  accessibilityLabel?: string;
  onPress: () => void;
  tone?: Tone;
  disabled?: boolean;
  icon?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label ?? accessibilityLabel}
      style={({ pressed }) => [
        styles.pill,
        toneStyles[tone],
        pressed && styles.pressed,
        disabled && styles.disabled,
        style,
      ]}
    >
      {icon}
      {label ? <Text style={[styles.pillLabel, tone === 'gold' && styles.goldLabel]}>{label}</Text> : null}
    </Pressable>
  );
}

export function CloseButton({ onPress, label }: { onPress: () => void; label: string }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      style={({ pressed }) => [styles.close, pressed && styles.pressed]}
    >
      <X color={colors.text} size={22} />
    </Pressable>
  );
}

export function Title({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[styles.title, style]}>{children}</Text>;
}

const styles = StyleSheet.create({
  overlay: { ...FILL, backgroundColor: trackerColors.backdrop, zIndex: 100 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  fill: { flex: 1 },
  sideways: { position: 'absolute' },
  panel: {
    width: '100%',
    maxWidth: 520,
    maxHeight: '100%',
    backgroundColor: trackerColors.panel,
    borderColor: trackerColors.panelBorder,
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  pill: {
    minHeight: 48,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  pillLabel: { color: colors.text, fontSize: fontSizes.md, fontWeight: '700' },
  goldLabel: { color: colors.background },
  pressed: { opacity: 0.8, transform: [{ scale: 0.98 }] },
  disabled: { opacity: 0.4 },
  close: {
    width: 44,
    height: 44,
    borderRadius: radii.md,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { color: colors.text, fontSize: fontSizes.lg, fontWeight: '700', textAlign: 'center' },
});

const toneStyles = StyleSheet.create({
  primary: { backgroundColor: colors.primary },
  secondary: { backgroundColor: trackerColors.raised, borderWidth: 1, borderColor: trackerColors.raisedBorder },
  danger: { backgroundColor: trackerColors.red },
  success: { backgroundColor: colors.success },
  gold: { backgroundColor: trackerColors.gold },
});
