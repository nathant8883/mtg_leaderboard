import { LADDER, powerText, rankText, type RankGroup, type RankRow } from '@podpal/core';
import { Image } from 'expo-image';
import { memo } from 'react';
import { Pressable, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { makeStyles, useTheme } from '@/theme';
import { alpha, artInk, ArtThumb, elevationStyle, Icon, Press, Text } from '@/ui';

interface PowerLadderProps {
  group: RankGroup;
  /** The deck whose card is open */
  peek: string | null;
  /** The deck the screen was opened from */
  from: string | null;
  onTile: (deckId: string) => void;
  /** Where each rung sits in the ladder, and how wide the ladder is: the card stands over its tile by them. */
  onRung: (ladder: number, at: number, y: number) => void;
  onWidth: (width: number) => void;
  /** Hold a tile still under a finger. */
  still: boolean;
}

/** A bracket as a ladder of rungs half a point apart, each rung its decks as commander tiles with their power. */
export function PowerLadder({ group, peek, from, onTile, onRung, onWidth, still }: PowerLadderProps) {
  const styles = useStyles();
  return (
    <View style={styles.ladder} onLayout={(event) => onWidth(event.nativeEvent.layout.width)}>
      {group.rungs.map((rung) => (
        <View key={rung.at} style={styles.rung} onLayout={(event: LayoutChangeEvent) => onRung(group.bracket, rung.at, event.nativeEvent.layout.y)}>
          <Text style={styles.at} allowFontScaling={false}>
            {rung.label}
          </Text>
          <View style={styles.tiles}>
            {rung.rows.map((row) => (
              <Tile key={row.deck.deck_id} row={row} on={row.deck.deck_id === peek} from={row.deck.deck_id === from} onTile={onTile} still={still} />
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

interface TileProps {
  row: RankRow;
  /** Its card is open */
  on: boolean;
  from: boolean;
  onTile: (deckId: string) => void;
  still: boolean;
}

const ART_POSITION = { top: '25%', left: '50%' } as const;

/** One deck: its commander's art with its power on it. A plain pressable and a picture, for a pod of hundreds. */
const Tile = memo(function Tile({ row, on, from, onTile, still }: TileProps) {
  const styles = useStyles();
  const { deck } = row;
  const ring = on || from ? styles.ringOn : row.mine ? styles.ringMine : styles.lift;
  return (
    <Pressable
      onPress={() => onTile(deck.deck_id)}
      accessibilityRole="button"
      accessibilityLabel={[deck.deck_name, deck.player_name, powerText(deck.power), row.lean ? `list Bracket ${deck.bracket}` : null].filter(Boolean).join(', ')}
      accessibilityState={{ expanded: on }}
      style={({ pressed }) => [styles.tile, ring, pressed && !still && styles.tilePressed]}
    >
      {deck.commander_image_url ? (
        <Image
          source={deck.commander_image_url}
          style={styles.art}
          contentFit="cover"
          contentPosition={ART_POSITION}
          recyclingKey={deck.commander_image_url}
        />
      ) : null}
      <View style={[styles.plate, row.mine && styles.plateMine]}>
        <Text style={[styles.power, row.mine && styles.powerMine]} allowFontScaling={false}>
          {powerText(deck.power)}
        </Text>
      </View>
      {row.lean ? <Sash lean={row.lean} on="tile" /> : null}
    </Pressable>
  );
});

/** A sash across a tile's or a thumb's top right corner: the deck's power plays under its list's rules bracket (red)
 *  or over it (blue) */
export function Sash({ lean, on }: { lean: 'under' | 'over'; on: 'tile' | 'thumb' }) {
  const styles = useStyles();
  const { colors, radius } = useTheme();
  // The tile's corner, or ArtThumb's
  const corner = on === 'tile' ? radius.sm : 6;
  return (
    <View pointerEvents="none" style={[styles.sashClip, { borderRadius: corner }]}>
      <View style={[styles.sash, { backgroundColor: lean === 'under' ? colors.signalLoss : colors.manaU }]} />
    </View>
  );
}

interface PeekCardProps {
  row: RankRow;
  /** Its top and left edge in the list, and its pointer's middle from its left edge */
  top: number;
  left: number;
  pointer: number;
}

/** A tile's card: name, player, power, rank and its move since the last game night; it opens the deck. */
export function PeekCard({ row, top, left, pointer }: PeekCardProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { deck } = row;
  const tint = row.move?.up ? colors.signalGain : colors.signalLoss;
  const label = [deck.deck_name, deck.player_name, powerText(deck.power), rankText(row.rank), row.move ? `${row.move.up ? 'up' : 'down'} ${row.move.text}` : null]
    .filter(Boolean)
    .join(', ');
  return (
    <View style={[styles.peekAt, { top, left }]} pointerEvents="box-none">
      <View style={[styles.pointer, { left: pointer - POINTER / 2 }]} />
      <Press href={{ pathname: '/deck/[deckId]', params: { deckId: deck.deck_id, tab: 'power' } }} label={label} scale={0.98} style={styles.peek}>
        <ArtThumb src={deck.commander_image_url} width={36} />
        <View style={styles.peekName}>
          <Text style={styles.peekTitle} numberOfLines={1}>
            {deck.deck_name}
          </Text>
          <Text variant="caption" color="textSecondary" numberOfLines={1}>
            {deck.player_name}
          </Text>
        </View>
        <View style={styles.peekValue}>
          <Text style={styles.peekPower}>{powerText(deck.power)}</Text>
          <View style={styles.peekRank}>
            <Text style={styles.peekSmall}>{rankText(row.rank)}</Text>
            {row.move ? (
              <View style={styles.move}>
                <Svg width={7} height={6} viewBox="0 0 7 6">
                  <Path d={row.move.up ? 'M3.5 0 7 6H0Z' : 'M0 0h7L3.5 6Z'} fill={tint} />
                </Svg>
                <Text style={[styles.peekSmall, { color: tint }]}>{row.move.text}</Text>
              </View>
            ) : null}
          </View>
        </View>
        <Icon name="next" size={16} color={colors.textTertiary} />
      </Press>
    </View>
  );
}

const POINTER = 12;

const useStyles = makeStyles(({ colors, radius, type, name }) => ({
  ladder: { gap: LADDER.rungGap },
  rung: { flexDirection: 'row', alignItems: 'flex-start' },
  at: {
    width: LADDER.label,
    paddingTop: 13,
    fontFamily: 'Archivo-SemiBold',
    fontSize: 12,
    lineHeight: 12,
    fontVariant: ['tabular-nums', 'lining-nums'],
    color: colors.textTertiary,
  },
  tiles: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: LADDER.gap },
  tile: { width: LADDER.tile, height: LADDER.tile, borderRadius: radius.sm, backgroundColor: colors.bgRaised },
  sashClip: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, overflow: 'hidden' },
  sash: { position: 'absolute', top: 5, right: -9, width: 30, height: 6, transform: [{ rotate: '45deg' }] },

  tilePressed: { transform: [{ scale: 0.96 }] },
  lift: elevationStyle(name, 2),
  ringMine: { boxShadow: `0 0 0 2px ${colors.accent}` },
  ringOn: { zIndex: 1, boxShadow: `0 0 0 2px ${colors.textPrimary}` },
  art: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderRadius: radius.sm },
  plate: { position: 'absolute', left: 2, right: 2, bottom: 2, borderRadius: radius.xs, backgroundColor: alpha(artInk.sunken, 0.72) },
  plateMine: { backgroundColor: colors.accent },
  power: {
    fontFamily: 'ArchivoCondensed-Bold',
    fontSize: 10,
    lineHeight: 13,
    textAlign: 'center',
    fontVariant: ['tabular-nums', 'lining-nums'],
    color: artInk.text,
  },
  powerMine: { color: colors.textInverse },
  peekAt: { position: 'absolute', zIndex: 10, width: LADDER.card, height: LADDER.cardHeight },
  peek: {
    height: LADDER.cardHeight,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: radius.md,
    backgroundColor: colors.bgRaised,
    boxShadow: `0 0 0 1px ${colors.lineSubtle}, ${elevationStyle(name, 2).boxShadow}`,
  },
  pointer: {
    position: 'absolute',
    bottom: -POINTER / 2,
    width: POINTER,
    height: POINTER,
    borderRadius: 2,
    backgroundColor: colors.bgRaised,
    transform: [{ rotate: '45deg' }],
  },
  peekName: { flex: 1, minWidth: 0 },
  peekTitle: { fontFamily: type.title.fontFamily, fontSize: 14, lineHeight: 18, color: colors.textPrimary },
  peekValue: { alignItems: 'flex-end' },
  peekPower: { fontFamily: 'ArchivoCondensed-Bold', fontSize: 18, lineHeight: 18, fontVariant: ['tabular-nums', 'lining-nums'], color: colors.textPrimary },
  peekRank: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  peekSmall: { fontFamily: 'Archivo-SemiBold', fontSize: 11, lineHeight: 11, fontVariant: ['tabular-nums', 'lining-nums'], color: colors.textTertiary },
  move: { flexDirection: 'row', alignItems: 'center', gap: 1 },
}));
