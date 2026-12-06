/**
 * Shared chart styling. Charts draw with Skia (victory-native), so text needs
 * an SkFont: the system font via matchFont, identical setup on iOS and Android.
 */
import { matchFont } from '@shopify/react-native-skia';
import { legacyColors as colors } from '@podpal/tokens';
import { useMemo } from 'react';
import { StyleSheet } from 'react-native';

export const chartColors = {
  /** The one series color */
  series: colors.primary,
  /** De-emphasized marks next to an emphasized one */
  muted: colors.textFaint,
  grid: colors.border,
  axisLabel: colors.textMuted,
  label: colors.textBody,
  /** Ring around markers so they read over the line */
  ring: colors.surface,
} as const;

export const HAIRLINE = StyleSheet.hairlineWidth;

/** Bars never grow past this thickness; the rest of the slot is air */
export const MAX_BAR_THICKNESS = 24;

export function useChartFont(size = 11) {
  return useMemo(() => matchFont({ fontSize: size }), [size]);
}
