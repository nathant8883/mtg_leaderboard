import { bracketTag, identityColors, initial, powerText } from '@podpal/core';
import { manaKey } from '@podpal/tokens';
import { Image } from 'expo-image';
import { Children, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { makeStyles, useTheme } from '@/theme';
import { useArt } from '@/ui/Art';
import { Chip, PlaceChip } from '@/ui/Chip';
import type { ManaColors } from '@/ui/helpers';
import { Icon } from '@/ui/Icon';
import { Press, type PressTarget } from '@/ui/internal/Press';
import { Ring } from '@/ui/internal/Ring';
import { alpha, artScrim, artShade, elevationStyle, EM_DASH, EN_DASH, onArt } from '@/ui/internal/util';
import { IdentityBar } from '@/ui/Mana';
import { Text } from '@/ui/Text';

/** A Magic card is 63 by 88 mm. */
const CARD_RATIO = 63 / 88;
/** Tiles in a rail are this wide. */
export const RAIL_TILE_WIDTH = 148;

/** Card corners scale with the tile, like a real card's. Starts from `width` and follows the laid-out size. */
function useCardRadius(width: number | undefined) {
  const { radius } = useTheme();
  const [measured, setMeasured] = useState(width ?? RAIL_TILE_WIDTH);
  return {
    radius: measured * radius.cardRatio,
    onLayout: (event: { nativeEvent: { layout: { width: number } } }) => {
      const next = Math.round(event.nativeEvent.layout.width);
      if (next > 0 && next !== measured) setMeasured(next);
    },
  };
}

export interface DeckTileProps extends PressTarget {
  /** The deck's name. */
  name: string;
  /** Under the name: the commander, or the owner on a leaderboard. */
  sub?: string;
  /** Commander art. Missing or broken: the deck's colours stand in, with the commander's initial. */
  art?: string | null;
  colors?: ManaColors;
  /** The commander's name: its initial is the no-art letter. Default: the deck's name. */
  commander?: string;
  /** 0 to 100. Null draws a dash; left out altogether, the record is the figure (a night's decks). */
  winRate?: number | null;
  wins?: number;
  losses?: number;
  /** False: the win rate alone, with no record beside it (a commander across every pod). Default true. */
  record?: boolean;
  /** A gem and the number on the art. */
  place?: number;
  /** The deck has a list: draws the list chip. */
  listed?: boolean;
  /** 1 to 5, drawn as B3 on the list chip. Implies `listed`. */
  bracket?: number | null;
  /** The deck's power, 1 to 10, drawn on the chip with a bolt in place of the list and bracket. */
  power?: number | null;
  /** The profile grid's larger name. */
  large?: boolean;
  /** The deck is switched off: drawn faded with this word on the art ("Disabled"). It can still be pressed; `disabled` is what stops that. */
  off?: string | null;
  /**
   * A small button of its own on the art's top-left corner (the owner's Edit). It sits beside
   * the tile rather than inside it, so pressing it does not press the tile.
   */
  corner?: ReactNode;
  /** A fixed width. Without one the tile fills its place in a `DeckGrid` or a `DeckRail`. */
  width?: number;
  accessibilityLabel?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

/** A deck as a card: 63:88, card corners, art under the scrim, name, record, identity bar. */
export function DeckTile({
  name,
  sub,
  art,
  colors: deckColors,
  commander,
  winRate,
  wins = 0,
  losses = 0,
  record: withRecord = true,
  place,
  listed = false,
  bracket,
  power,
  large = false,
  off,
  corner,
  width,
  accessibilityLabel,
  testID,
  style,
  ...target
}: DeckTileProps) {
  const styles = useStyles();
  const { colors, name: themeName, motion } = useTheme();
  const card = useCardRadius(width);
  const image = useArt(art);

  const rate = winRate == null ? EM_DASH : `${Math.round(winRate)}%`;
  const record = `${wins}${EN_DASH}${losses}`;
  const tag = bracketTag(bracket);
  const hasList = listed || bracket != null;
  const label =
    accessibilityLabel ??
    [name, off || null, sub, place != null ? `place ${place}` : null, winRate == null ? null : `win rate ${rate}`, withRecord ? `record ${wins} wins ${losses} losses` : null, power != null ? `power ${powerText(power)}` : tag ? `bracket ${bracket}` : null]
      .filter(Boolean)
      .join(', ');

  const tile = (
    <Press
      {...target}
      scale={0.98}
      label={label}
      plainRole="image"
      testID={testID}
      style={[styles.tile, elevationStyle(themeName, 2), { borderRadius: card.radius }, width != null && { width }, off ? styles.off : corner == null && style]}
    >
      <View style={[StyleSheet.absoluteFill, styles.clip, { borderRadius: card.radius }]} onLayout={card.onLayout}>
        {image.shown && art ? (
          <Image
            source={art}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            contentPosition={{ top: '30%', left: '50%' }}
            transition={motion.quick}
            recyclingKey={art}
            onError={image.onError}
          />
        ) : (
          <>
            <View style={[StyleSheet.absoluteFill, styles.fallback]}>
              {identityColors(deckColors).map((color) => (
                <View key={color} style={[styles.fallbackPart, { backgroundColor: colors[manaKey[color]] }]} />
              ))}
            </View>
            <View style={[StyleSheet.absoluteFill, styles.mono]}>
              <Text style={styles.monoText}>{initial(commander ?? name)}</Text>
            </View>
          </>
        )}
        <View style={[StyleSheet.absoluteFill, { backgroundImage: artScrim(themeName) }]} />

        {place != null ? <PlaceChip place={place} style={styles.place} /> : null}
        {power != null ? (
          <View style={styles.listed}>
            <Icon name="bolt" size={12} color={alpha(onArt, 0.7)} />
            <Text style={styles.listedText}>{powerText(power)}</Text>
          </View>
        ) : hasList ? (
          <View style={styles.listed}>
            <Icon name="list" size={12} color={alpha(onArt, 0.7)} />
            {tag ? <Text style={styles.listedText}>{tag}</Text> : null}
          </View>
        ) : null}

        <View style={styles.meta}>
          <Text style={[styles.name, large && styles.nameLarge]} numberOfLines={2}>
            {name}
          </Text>
          {sub ? (
            <Text style={styles.sub} numberOfLines={1}>
              {sub}
            </Text>
          ) : null}
          <View style={styles.record}>
            {winRate === undefined ? (
              <Text style={styles.rate}>{record}</Text>
            ) : (
              <>
                <Text style={styles.rate}>{rate}</Text>
                {withRecord ? <Text style={styles.recordText}>{record}</Text> : null}
              </>
            )}
          </View>
        </View>
        <IdentityBar colors={deckColors} flush style={styles.identity} />
      </View>
    </Press>
  );
  if (!off && corner == null) return tile;
  // The word sits over the dimmed tile at full strength, under the corner button when there is one
  return (
    <View style={style}>
      {tile}
      {off ? (
        <View style={[styles.offChip, corner != null && styles.offChipLow]} pointerEvents="none">
          <Chip>{off}</Chip>
        </View>
      ) : null}
      {corner != null ? <View style={styles.corner}>{corner}</View> : null}
    </View>
  );
}

export interface AddDeckTileProps extends PressTarget {
  /** Other words. Default "Add deck". */
  children?: string;
  /** A slim full-width bar above the decks, in place of a tile among them. */
  bar?: boolean;
  width?: number;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

/** The outlined tile that adds a deck, in the same card shape; with `bar` a slim outlined row above the decks. */
export function AddDeckTile({ children = 'Add deck', bar = false, width, testID, style, ...target }: AddDeckTileProps) {
  const styles = useStyles();
  const { colors, radius } = useTheme();
  const card = useCardRadius(width);
  if (bar) {
    return (
      <Press {...target} scale={0.98} testID={testID} style={[styles.addBar, style]}>
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <Ring color={colors.lineStrong} width={1.5} radius={radius.sm} />
        </View>
        <Icon name="plus" size={20} color={colors.textSecondary} />
        <Text style={styles.addText}>{children}</Text>
      </Press>
    );
  }
  return (
    <Press {...target} scale={0.98} testID={testID} style={[styles.add, { borderRadius: card.radius }, width != null && { width }, style]}>
      <View style={StyleSheet.absoluteFill} onLayout={card.onLayout} pointerEvents="none">
        <Ring color={colors.lineStrong} width={1.5} radius={card.radius} />
      </View>
      <Icon name="plus" size={28} color={colors.textSecondary} />
      <Text style={styles.addText}>{children}</Text>
    </Press>
  );
}

export interface CardFaceProps extends PressTarget {
  /** The card's picture. */
  src?: string | null;
  /** Read by screen readers; written on the tile when there is no picture. */
  name: string;
  /** The chosen one of several: an accent ring and a check. */
  selected?: boolean;
  width?: number;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

/** A card's own picture in the card shape, for lists of cards. Lay them out with a grid of your own. */
export function CardFace({ src, name, selected = false, width, testID, style, ...target }: CardFaceProps) {
  const styles = useStyles();
  const { colors, motion, name: themeName } = useTheme();
  const card = useCardRadius(width);
  const image = useArt(src);
  return (
    <Press
      {...target}
      scale={0.98}
      label={selected ? `${name}, chosen` : name}
      state={selected ? { selected: true } : undefined}
      plainRole="image"
      testID={testID}
      style={[styles.face, elevationStyle(themeName, 2), { borderRadius: card.radius }, width != null && { width, height: width / CARD_RATIO }, style]}
    >
      <View style={[StyleSheet.absoluteFill, styles.clip, styles.faceInner, { borderRadius: card.radius }]} onLayout={card.onLayout}>
        {image.shown && src ? (
          <Image source={src} style={StyleSheet.absoluteFill} contentFit="cover" transition={motion.quick} recyclingKey={src} onError={image.onError} />
        ) : (
          <Text variant="label" color="textSecondary" align="center" numberOfLines={4}>
            {name}
          </Text>
        )}
      </View>
      {selected ? (
        <>
          <Ring color={colors.accent} width={2} radius={card.radius} />
          <View style={styles.faceCheck} pointerEvents="none">
            <Icon name="check" size={14} color={colors.textInverse} strokeWidth={2.5} />
          </View>
        </>
      ) : null}
    </Press>
  );
}

export interface DeckGridProps {
  /** `DeckTile`s and an `AddDeckTile`. */
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}

/** Tiles two to a row. */
export function DeckGrid({ children, style }: DeckGridProps) {
  const styles = useStyles();
  return (
    <View style={[styles.grid, style]}>
      {Children.toArray(children).map((child, index) => (
        <View key={(child as { key?: string | null }).key ?? index} style={styles.gridCell}>
          {child}
        </View>
      ))}
    </View>
  );
}

export interface DeckRailProps {
  children: ReactNode;
  /** Runs past the page gutter to the screen edges. Default true. */
  bleed?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** Tiles in a row that scrolls sideways, each 148 wide. */
export function DeckRail({ children, bleed = true, style }: DeckRailProps) {
  const styles = useStyles();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={[styles.rail, bleed && styles.bleed, style]}
      contentContainerStyle={[styles.railContent, bleed && styles.bleedContent]}
    >
      {Children.toArray(children).map((child, index) => (
        <View key={(child as { key?: string | null }).key ?? index} style={styles.railCell}>
          {child}
        </View>
      ))}
    </ScrollView>
  );
}

const GRID_GAP = 12;

const useStyles = makeStyles(({ colors, radius, space, type }) => ({
  tile: { aspectRatio: CARD_RATIO, backgroundColor: colors.bgRaised },
  clip: { overflow: 'hidden' },
  fallback: { flexDirection: 'row' },
  fallbackPart: { flex: 1, opacity: 0.5 },
  mono: { alignItems: 'center', justifyContent: 'center', paddingBottom: 50 },
  monoText: { fontFamily: type.life.fontFamily, fontSize: 64, lineHeight: 72, color: alpha(onArt, 0.85) },
  place: { position: 'absolute', top: space[2], left: space[2] },
  off: { opacity: 0.55 },
  offChip: { position: 'absolute', top: space[2], left: space[2] },
  offChipLow: { top: 44 },
  corner: { position: 'absolute', top: 6, left: 6 },
  listed: {
    position: 'absolute',
    top: space[2],
    right: space[2],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
    height: 22,
    paddingHorizontal: 7,
    borderRadius: 6,
    backgroundColor: alpha(artShade, 0.72),
  },
  listedText: { fontFamily: type.title.fontFamily, fontSize: 11, lineHeight: 14, color: onArt },
  meta: { position: 'absolute', left: 10, right: 10, bottom: 10 },
  name: { fontFamily: type.displayM.fontFamily, fontSize: 16, lineHeight: 19, color: onArt },
  nameLarge: { fontSize: 17, lineHeight: 20 },
  sub: { marginTop: 1, fontFamily: type.body.fontFamily, fontSize: 11.5, lineHeight: 15, color: alpha(onArt, 0.72) },
  record: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: space[2] },
  rate: { fontFamily: type.statM.fontFamily, fontSize: 20, lineHeight: 22, color: onArt, fontVariant: ['tabular-nums'] },
  recordText: { fontFamily: type.title.fontFamily, fontSize: 13, lineHeight: 16, color: onArt, fontVariant: ['tabular-nums'] },
  identity: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  add: { aspectRatio: CARD_RATIO, alignItems: 'center', justifyContent: 'center', gap: space[2] },
  addBar: { height: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space[2] },
  addText: { fontFamily: type.title.fontFamily, fontSize: 14, lineHeight: 18, color: colors.textSecondary },
  face: { aspectRatio: CARD_RATIO, backgroundColor: colors.bgRaised },
  faceCheck: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 22,
    height: 22,
    borderRadius: radius.full,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  faceInner: { alignItems: 'center', justifyContent: 'center', padding: space[2] },
  grid: { flexDirection: 'row', flexWrap: 'wrap', margin: -GRID_GAP / 2 },
  gridCell: { width: '50%', padding: GRID_GAP / 2 },
  rail: { flexGrow: 0 },
  railContent: { gap: GRID_GAP },
  railCell: { width: RAIL_TILE_WIDTH },
  bleed: { marginHorizontal: -space.gutter },
  bleedContent: { paddingHorizontal: space.gutter },
}));
