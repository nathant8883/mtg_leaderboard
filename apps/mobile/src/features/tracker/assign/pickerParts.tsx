/** Full-screen seat picker chrome and tiles (port of web's smash-select) */
import { getSeatColor, isSideways, MANA_COLORS, sortManaColors, type SeatRotation } from '@podpal/core';
import { legacyColors as colors, legacyFontSizes as fontSizes, legacyRadii as radii, legacySpacing as spacing } from '@podpal/tokens';
import { Image } from 'expo-image';
import { ArrowLeft } from 'lucide-react-native';
import { createContext, useContext, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, SlideInRight } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FILL, ROTATED, Turned, trackerColors } from '@/features/tracker/components/primitives';
import type { Deck, Player } from '@/features/tracker/assign/podData';

/** True inside a picker turned to a short side, which is only as wide as the phone is tall */
const NarrowPicker = createContext(false);

export function PickerScreen({
  seat,
  title,
  rotation,
  onBack,
  action,
  children,
}: {
  seat: number;
  title: string;
  /** Face the seat the picker is for */
  rotation: SeatRotation;
  onBack: () => void;
  action?: { label: string; onPress: () => void };
  children: ReactNode;
}) {
  const seatColor = getSeatColor(seat);
  const sideways = isSideways(rotation);
  const content = (
    <Animated.View entering={SlideInRight.duration(220)} style={styles.fill}>
      <View style={[styles.header, { backgroundColor: seatColor.primary }]}>
        <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel="Back" hitSlop={8} style={styles.headerBtn}>
          <ArrowLeft color={colors.text} size={24} />
        </Pressable>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {title}
        </Text>
        {action ? (
          <Pressable onPress={action.onPress} accessibilityRole="button" style={styles.headerAction}>
            <Text style={styles.headerActionText}>{action.label}</Text>
          </Pressable>
        ) : (
          <View style={styles.headerBtn} />
        )}
      </View>
      {children}
    </Animated.View>
  );
  return (
    <Animated.View entering={FadeIn.duration(120)} style={styles.screen}>
      {/* The safe area stays the screen's own; a picker for a short side is turned inside it */}
      <SafeAreaView style={[styles.fill, rotation === 180 && ROTATED]} edges={['top', 'bottom', 'left', 'right']}>
        {sideways ? (
          <NarrowPicker.Provider value>
            <Turned rotation={rotation} style={styles.fill}>
              {content}
            </Turned>
          </NarrowPicker.Provider>
        ) : (
          content
        )}
      </SafeAreaView>
    </Animated.View>
  );
}

export function TileGrid({ children }: { children: ReactNode }) {
  return <ScrollView contentContainerStyle={styles.grid}>{children}</ScrollView>;
}

export function PickerLoading() {
  return (
    <View style={styles.message}>
      <ActivityIndicator color={colors.primary} size="large" />
    </View>
  );
}

export function PickerMessage({ text, children }: { text: string; children?: ReactNode }) {
  return (
    <View style={styles.message}>
      <Text style={styles.messageText}>{text}</Text>
      {children}
    </View>
  );
}

export function PlayerTile({
  player,
  onPress,
  takenSeat,
}: {
  player: Player;
  onPress: () => void;
  takenSeat?: number;
}) {
  const image = player.custom_avatar || player.picture;
  return (
    <Pressable
      onPress={onPress}
      disabled={!!takenSeat}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!takenSeat }}
      style={({ pressed }) => [styles.playerTile, pressed && styles.pressed, takenSeat ? styles.taken : null]}
    >
      <View style={styles.avatar}>
        {image ? (
          <Image source={image} style={styles.avatarImg} contentFit="cover" />
        ) : (
          <Text style={styles.avatarLetter}>{player.avatar || player.name[0]?.toUpperCase()}</Text>
        )}
      </View>
      <Text style={styles.playerName} numberOfLines={1}>
        {player.name}
      </Text>
      {takenSeat ? (
        <View style={[styles.badge, { backgroundColor: getSeatColor(takenSeat).primary }]}>
          <Text style={styles.badgeText}>P{takenSeat}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

export function ColorPips({ colors: deckColors, size = 14 }: { colors: string[]; size?: number }) {
  return (
    <View style={styles.pips}>
      {sortManaColors(deckColors).map((c) => (
        <View
          key={c}
          style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: MANA_COLORS[c].primary, borderWidth: 1, borderColor: 'rgba(0,0,0,0.4)' }}
        />
      ))}
    </View>
  );
}

export function DeckTile({ deck, onPress, disabled }: { deck: Deck; onPress: () => void; disabled?: boolean }) {
  const narrow = useContext(NarrowPicker);
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={deck.name}
      style={({ pressed }) => [styles.deckTile, narrow && styles.tileNarrow, pressed && styles.pressed, disabled && styles.taken]}
    >
      {deck.commander_image_url ? (
        <Image source={deck.commander_image_url} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />
      ) : null}
      <View style={styles.deckShade} />
      {deck.colors.length > 0 && (
        <View style={styles.deckPips}>
          <ColorPips colors={deck.colors} />
        </View>
      )}
      <View style={styles.deckInfo}>
        <Text style={styles.deckName} numberOfLines={1}>
          {deck.name}
        </Text>
        <Text style={styles.deckCommander} numberOfLines={1}>
          {deck.commander}
        </Text>
      </View>
    </Pressable>
  );
}

export function ActionTile({ label, icon, onPress }: { label: string; icon: ReactNode; onPress: () => void }) {
  const narrow = useContext(NarrowPicker);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.deckTile, styles.actionTile, narrow && styles.tileNarrow, pressed && styles.pressed]}
    >
      {icon}
      <Text style={styles.actionLabel}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { ...FILL, backgroundColor: colors.background, zIndex: 50 },
  fill: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.lg,
    margin: spacing.sm,
  },
  headerBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { flex: 1, color: colors.text, fontSize: fontSizes.xl, fontWeight: '800' },
  headerAction: {
    minHeight: 44,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.md,
    backgroundColor: 'rgba(0,0,0,0.25)',
    justifyContent: 'center',
  },
  headerActionText: { color: colors.text, fontSize: fontSizes.md, fontWeight: '700' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, padding: spacing.md, justifyContent: 'center' },
  message: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, padding: spacing.lg },
  messageText: { color: colors.textMuted, fontSize: fontSizes.md },
  pressed: { opacity: 0.85, transform: [{ scale: 0.97 }] },
  taken: { opacity: 0.35 },
  playerTile: {
    width: 128,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
    borderRadius: radii.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    gap: spacing.sm,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    overflow: 'hidden',
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImg: { width: '100%', height: '100%' },
  avatarLetter: { color: colors.text, fontSize: fontSizes.xl, fontWeight: '700' },
  playerName: { color: colors.text, fontSize: fontSizes.sm, fontWeight: '700' },
  badge: { position: 'absolute', top: 6, right: 6, borderRadius: radii.sm, paddingHorizontal: 6, paddingVertical: 2 },
  badgeText: { color: colors.text, fontSize: fontSizes.xs, fontWeight: '800' },
  pips: { flexDirection: 'row', gap: 3 },
  deckTile: {
    width: 180,
    height: 120,
    borderRadius: radii.lg,
    overflow: 'hidden',
    backgroundColor: trackerColors.raised,
    justifyContent: 'flex-end',
  },
  // Two to a row in a picker turned to a short side
  tileNarrow: { width: '47%' },
  deckShade: { ...FILL, backgroundColor: 'rgba(0,0,0,0.35)' },
  deckPips: { position: 'absolute', top: spacing.sm, left: spacing.sm },
  deckInfo: { padding: spacing.sm, backgroundColor: 'rgba(0,0,0,0.55)' },
  deckName: { color: colors.text, fontSize: fontSizes.sm, fontWeight: '800' },
  deckCommander: { color: colors.textBody, fontSize: fontSizes.xs },
  actionTile: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: trackerColors.raisedBorder,
    backgroundColor: colors.surface,
  },
  actionLabel: { color: colors.textBody, fontSize: fontSizes.sm, fontWeight: '700' },
});
