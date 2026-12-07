/**
 * Chart styling from the theme. Charts draw with Skia (victory-native), so their text needs
 * an SkFont: Skia loads the same Archivo file the rest of the app's small text uses, which
 * gives the same letters on Android, iOS and the browser preview.
 */
import { useFont } from '@shopify/react-native-skia';
import { StyleSheet } from 'react-native';

import { fontAssets, useTheme } from '@/theme';

export interface ChartColors {
  /** A line */
  line: string;
  /** Bars that all count the same */
  series: string;
  /** The marks that carry the story: a column above the rest, the point being read */
  emphasis: string;
  /** Marks that stand back beside an emphasised one */
  muted: string;
  /** What a bar is measured against */
  track: string;
  grid: string;
  axisLabel: string;
  label: string;
  /** Ring around markers so they read over the line */
  ring: string;
}

/** The chart colours for the theme on screen. */
export function useChartColors(): ChartColors {
  const { colors } = useTheme();
  return {
    line: colors.textPrimary,
    series: colors.textSecondary,
    emphasis: colors.accent,
    muted: colors.lineStrong,
    track: colors.bgSunken,
    grid: colors.lineSubtle,
    axisLabel: colors.textTertiary,
    label: colors.textSecondary,
    ring: colors.bgSurface,
  };
}

export const HAIRLINE = StyleSheet.hairlineWidth;

/** Bars never grow past this thickness; the rest of the slot is air */
export const MAX_BAR_THICKNESS = 24;

/** The font of chart labels: the caption face. Null until Skia has read the file; labels appear when it has. */
export function useChartFont(size = 11) {
  const { type } = useTheme();
  return useFont(fontAssets[type.caption.fontFamily], size);
}
