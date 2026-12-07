/**
 * Small pieces the home and pod screens share: a pressable for the things the kit has no
 * component for (the header's name, a card, a member's face), the look of a card, and the
 * colours of words that sit on commander art.
 */
import { nightColors, webElevation, type ThemeName } from '@podpal/tokens';
import { router, type Href } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, type AccessibilityRole, type StyleProp, type ViewStyle } from 'react-native';

/** The knot, PodPal's mark. */
export const KNOT = require('@/assets/images/splash-icon.png') as number;

/** Words and icons on commander art stay light in both themes. */
export const onArt = {
  text: nightColors.textPrimary,
  shade: nightColors.bgOverlay,
  gain: nightColors.signalGain,
  loss: nightColors.signalLoss,
  veil: nightColors.bgCanvas,
} as const;

/** A six-digit token colour at an opacity. */
export function tint(hex: string, opacity: number): string {
  const value = parseInt(hex.replace('#', ''), 16);
  return `rgba(${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255}, ${opacity})`;
}

/** A card's lift off the page, as the kit's panels have it. */
export function cardLift(theme: ThemeName): { boxShadow: string } {
  return { boxShadow: webElevation[theme][1] };
}

export interface TapProps {
  children: ReactNode;
  onPress?: () => void;
  /** A route, pushed on a tap. */
  href?: Href;
  disabled?: boolean;
  /** What it is called by a screen reader. */
  label?: string;
  role?: AccessibilityRole;
  hitSlop?: number;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

/** Something to press that is not one of the kit's controls. Plain content when there is nothing to do. */
export function Tap({ children, onPress, href, disabled, label, role, hitSlop, testID, style }: TapProps) {
  const act = onPress ?? (href ? () => router.push(href) : undefined);
  return (
    <Pressable
      onPress={act}
      disabled={disabled || !act}
      accessible={act ? true : undefined}
      accessibilityRole={act ? (role ?? (href ? 'link' : 'button')) : undefined}
      accessibilityLabel={label}
      hitSlop={hitSlop}
      testID={testID}
      style={({ pressed }) => [style, pressed && PRESSED]}
    >
      {children}
    </Pressable>
  );
}

const PRESSED: ViewStyle = { opacity: 0.72 };
