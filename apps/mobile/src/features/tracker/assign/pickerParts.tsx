/** A seat's full-screen pickers: the screen they sit in and their tiles */
import { isSideways, type SeatRotation } from '@podpal/core';
import { nightColors, scrims } from '@podpal/tokens';
import { Image } from 'expo-image';
import { createContext, useContext, type ReactNode } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, SlideInRight } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScrollViewMarker } from 'react-native-screens/experimental';

import type { Deck, Player } from '@/features/tracker/assign/podData';
import { ROTATED, Turned } from '@/features/tracker/components/primitives';
import { Edge, Tap, useHardwareBack, useReducedMotion } from '@/features/tracker/parts';
import { makeStyles, useTheme } from '@/theme';
import { Avatar, avatarSrc, Button, Icon, IconButton, IdentityBar, ManaPips, Text, useArt, type IconName } from '@/ui';

/** True inside a picker turned to a short side, which is only as wide as the phone is tall */
const NarrowPicker = createContext(false);

export function PickerScreen({
  title,
  rotation,
  onBack,
  action,
  children,
}: {
  title: string;
  /** Face the seat the picker is for */
  rotation: SeatRotation;
  onBack: () => void;
  action?: { label: string; onPress: () => void };
  children: ReactNode;
}) {
  const styles = useStyles();
  const { motion } = useTheme();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const sideways = isSideways(rotation);
  useHardwareBack(onBack);
  const content = (
    <Animated.View entering={reduced ? undefined : SlideInRight.duration(motion.base)} style={styles.fill}>
      <View style={styles.head}>
        <IconButton icon="back" label="Back" variant="plain" onPress={onBack} />
        <Text variant="displayS" align="center" numberOfLines={1} accessibilityRole="header" style={styles.title}>
          {title}
        </Text>
        {action ? (
          <Button size="s" variant="secondary" icon="plus" onPress={action.onPress}>
            {action.label}
          </Button>
        ) : (
          <View style={styles.spacer} />
        )}
      </View>
      {children}
    </Animated.View>
  );
  return (
    <Animated.View entering={reduced ? undefined : FadeIn.duration(motion.quick)} style={styles.screen}>
      {/* The safe area stays the screen's own; a picker for a short side is turned inside it */}
      <View
        style={[
          styles.fill,
          { paddingTop: insets.top, paddingRight: insets.right, paddingBottom: insets.bottom, paddingLeft: insets.left },
          rotation === 180 && ROTATED,
        ]}
      >
        {sideways ? (
          <NarrowPicker.Provider value>
            <Turned rotation={rotation} style={styles.fill}>
              {content}
            </Turned>
          </NarrowPicker.Provider>
        ) : (
          content
        )}
      </View>
    </Animated.View>
  );
}

/**
 * A quick add (a guest's name, a quick deck) as a plain screen held upright, whichever seat it
 * is for: the phone is turned for typing (usePortrait), so it is never turned to the seat.
 */
export function FormScreen({ title, onBack, children }: { title: string; onBack: () => void; children: ReactNode }) {
  const styles = useStyles();
  const { space } = useTheme();
  const insets = useSafeAreaInsets();
  useHardwareBack(onBack);
  return (
    <View style={styles.screen}>
      <KeyboardAvoidingView behavior="padding" style={styles.fill}>
        <View style={[styles.head, { height: 56 + insets.top, paddingTop: insets.top, paddingLeft: insets.left + space[3], paddingRight: insets.right + space[3] }]}>
          <IconButton icon="back" label="Back" variant="plain" onPress={onBack} />
          <Text variant="displayS" align="center" numberOfLines={1} accessibilityRole="header" style={styles.title}>
            {title}
          </Text>
          <View style={styles.spacer} />
        </View>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            styles.form,
            { paddingLeft: insets.left + space[5], paddingRight: insets.right + space[5], paddingBottom: insets.bottom + space[5] },
          ]}
        >
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

export function TileGrid({ children }: { children: ReactNode }) {
  const styles = useStyles();
  const grid = <ScrollView contentContainerStyle={styles.grid}>{children}</ScrollView>;
  if (Platform.OS !== 'ios') return grid;
  // iOS 26 blurs a list's edges, and a picker turned to a short side got the blur across most of
  // its tiles. The stack's scrollEdgeEffects only reaches a list there when the screen opens, so
  // the picker's own list is told here.
  return (
    <ScrollViewMarker style={styles.fill} scrollEdgeEffects={NO_EDGE_EFFECTS}>
      {grid}
    </ScrollViewMarker>
  );
}

const NO_EDGE_EFFECTS = { top: 'hidden', bottom: 'hidden', left: 'hidden', right: 'hidden' } as const;

export function PickerLoading() {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={styles.message} accessibilityRole="progressbar" accessibilityLabel="Loading">
      <ActivityIndicator color={colors.textSecondary} size="large" />
    </View>
  );
}

/** What a picker shows in place of its tiles. Lay an `EmptyState` or a line and a button in it. */
export function PickerMessage({ children }: { children: ReactNode }) {
  const styles = useStyles();
  return <View style={styles.message}>{children}</View>;
}

export function PlayerTile({ player, onPress, takenSeat }: { player: Player; onPress: () => void; takenSeat?: number }) {
  const styles = useStyles();
  const { radius } = useTheme();
  const narrow = useContext(NarrowPicker);
  return (
    <Tap
      onPress={onPress}
      disabled={!!takenSeat}
      accessibilityLabel={player.name}
      accessibilityState={{ disabled: !!takenSeat }}
      style={[styles.person, narrow && styles.personNarrow, takenSeat ? styles.taken : null]}
    >
      <Edge radius={radius.md} />
      <Avatar name={player.name} src={avatarSrc(player.custom_avatar, player.picture)} size={48} decorative />
      <Text variant="label" numberOfLines={1} style={styles.personName}>
        {player.name}
      </Text>
      {takenSeat ? (
        <View style={styles.tag}>
          <Text variant="caption" color="textSecondary">
            Seat {takenSeat}
          </Text>
        </View>
      ) : null}
    </Tap>
  );
}

/** A deck: its commander's art under the scrim, its colours, its name */
export function DeckTile({ deck, onPress, disabled }: { deck: Deck; onPress: () => void; disabled?: boolean }) {
  const styles = useStyles();
  const { name, motion } = useTheme();
  const narrow = useContext(NarrowPicker);
  const art = useArt(deck.commander_image_url);
  return (
    <Tap
      onPress={onPress}
      disabled={disabled}
      accessibilityLabel={deck.name}
      accessibilityState={{ disabled: !!disabled }}
      style={[styles.deck, narrow && styles.tileNarrow, disabled && styles.deckTaken]}
    >
      {art.shown && deck.commander_image_url ? (
        <Image
          source={deck.commander_image_url}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          contentPosition={{ top: '20%', left: '50%' }}
          transition={motion.quick}
          onError={art.onError}
        />
      ) : null}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundImage: scrims[name].art }]} />
      {deck.colors.length > 0 ? <ManaPips colors={deck.colors} style={styles.deckPips} /> : null}
      <View style={styles.deckWords}>
        <Text style={styles.deckName} numberOfLines={1}>
          {deck.name}
        </Text>
        <Text variant="caption" numberOfLines={1} style={styles.deckCommander}>
          {deck.commander}
        </Text>
      </View>
      <IdentityBar colors={deck.colors} flush style={styles.deckIdentity} />
    </Tap>
  );
}

/** Quick add and Borrow: outlined tiles after the decks */
export function ActionTile({ label, icon, onPress }: { label: string; icon: IconName; onPress: () => void }) {
  const styles = useStyles();
  const { colors, radius } = useTheme();
  const narrow = useContext(NarrowPicker);
  return (
    <Tap onPress={onPress} accessibilityLabel={label} style={[styles.deck, styles.action, narrow && styles.tileNarrow]}>
      <Edge radius={radius.md} strong />
      <Icon name={icon} size={28} color={colors.textSecondary} />
      <Text variant="label" color="textSecondary">
        {label}
      </Text>
    </Tap>
  );
}

const useStyles = makeStyles(({ colors, radius, size, space, type }) => ({
  screen: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 50, backgroundColor: colors.bgCanvas },
  fill: { flex: 1 },
  head: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingHorizontal: space[3],
    backgroundColor: colors.bgSurface,
    borderBottomWidth: 1,
    borderBottomColor: colors.lineSubtle,
  },
  title: { flex: 1, minWidth: 0 },
  spacer: { width: size.touch },
  form: { gap: space[4], paddingTop: space[3] },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space[3], padding: space[3] },
  message: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space[3], padding: space[4] },
  taken: { opacity: 0.38 },
  person: {
    width: 128,
    alignItems: 'center',
    gap: 6,
    paddingTop: 14,
    paddingBottom: 10,
    paddingHorizontal: 6,
    borderRadius: radius.md,
    backgroundColor: colors.bgSurface,
  },
  personNarrow: { width: '30%' },
  personName: { maxWidth: '100%' },
  tag: {
    position: 'absolute',
    top: space[1],
    right: space[1],
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: radius.xs,
    backgroundColor: colors.bgRaised,
  },
  deck: {
    width: 180,
    height: 120,
    overflow: 'hidden',
    borderRadius: radius.md,
    // Under art and light words in both themes
    backgroundColor: nightColors.bgRaised,
  },
  // Two to a row in a picker turned to a short side
  tileNarrow: { width: '47%' },
  deckTaken: { opacity: 0.3 },
  deckPips: { position: 'absolute', top: space[2], left: space[2] },
  deckWords: { position: 'absolute', left: 10, right: 10, bottom: 10 },
  // On art the words are light in both themes
  deckName: { fontFamily: type.displayM.fontFamily, fontSize: 16, lineHeight: 19, color: nightColors.textPrimary },
  deckCommander: { color: nightColors.textSecondary },
  deckIdentity: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  action: { alignItems: 'center', justifyContent: 'center', gap: space[2], backgroundColor: 'transparent' },
}));
