/** Small building blocks shared by the games and event screens. */
import type { EventDraftSet } from '@podpal/api-client';
import { nightColors, type } from '@podpal/tokens';
import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { makeStyles, useTheme } from '@/theme';

/** A six-digit token colour at an opacity, for halos and tinted fills. */
export function alpha(hex: string, opacity: number): string {
  const value = parseInt(hex.replace('#', ''), 16);
  return `rgba(${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255}, ${opacity})`;
}

/** Text and icons on commander art stay light in both themes. */
export const ON_ART = nightColors.textPrimary;
/** What a name on art is shadowed with, and what a mark on art is cut out of. */
export const ART_SHADE = nightColors.bgSunken;

/** The text colour of a place: first mythic, second rare, third uncommon, the rest quiet. */
export function useRankColor(): (rank: number) => string {
  const { colors } = useTheme();
  return (rank) => (rank === 1 ? colors.rarityMythic : rank === 2 ? colors.rarityRare : rank === 3 ? colors.rarityUncommon : colors.textTertiary);
}

/** A screen's content while it loads. */
export function LoadingBlock({ fill = false }: { fill?: boolean }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={[styles.loading, fill && styles.loadingFill]} accessible accessibilityRole="progressbar" accessibilityLabel="Loading">
      <ActivityIndicator color={colors.textSecondary} />
    </View>
  );
}

/** The two buttons of a confirming sheet, the one that does it over the one that does not. */
export function ConfirmButtons({ children }: { children: ReactNode }) {
  const styles = useStyles();
  return <View style={styles.confirm}>{children}</View>;
}

/** The live mark: an event, or a pod, that is being played right now. `onArt` sets it on a dark disc. */
export function LiveDot({ onArt = false, style }: { onArt?: boolean; style?: StyleProp<ViewStyle> }) {
  const styles = useStyles();
  return (
    <View style={[onArt ? styles.liveOnArt : styles.liveHalo, style]} accessible accessibilityRole="image" accessibilityLabel="Live">
      <View style={styles.live} />
    </View>
  );
}

/** A set's symbol. They come as black glyphs, so they take the text colour. */
export function SetIcon({ set, size = 16 }: { set: Pick<EventDraftSet, 'icon_svg_uri' | 'name'>; size?: number }) {
  const { colors } = useTheme();
  return (
    <Image
      source={set.icon_svg_uri}
      style={{ width: size, height: size }}
      contentFit="contain"
      tintColor={colors.textPrimary}
      accessibilityLabel={set.name}
    />
  );
}

/**
 * Layout and text styles the home screen's events entry still reads. They are the night
 * colours whatever the theme is: new code uses the kit instead.
 */
export const eventStyles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  grow: { flex: 1, minWidth: 0 },
  name: { color: nightColors.textPrimary, fontFamily: type.title.fontFamily, fontSize: 16 },
  meta: { color: nightColors.textSecondary, fontFamily: type.bodyS.fontFamily, fontSize: 14 },
  sectionLabel: { color: nightColors.textSecondary, fontFamily: type.label.fontFamily, fontSize: 12 },
});

const useStyles = makeStyles(({ colors, radius, space }) => ({
  loading: { alignItems: 'center', justifyContent: 'center', minHeight: 120 },
  loadingFill: { flex: 1, backgroundColor: colors.bgCanvas },
  confirm: { gap: space[3], paddingTop: space[2] },
  live: { width: 10, height: 10, borderRadius: radius.full, backgroundColor: colors.signalGain },
  liveHalo: { padding: 4, borderRadius: radius.full, backgroundColor: alpha(colors.signalGain, 0.18), flexShrink: 0 },
  liveOnArt: { padding: 4, borderRadius: radius.full, backgroundColor: ART_SHADE, flexShrink: 0 },
}));
