/**
 * The pieces a die is picked with, in Customize (the player's die) and on a deck's Die page (the
 * deck's own die): the seat card, the rails of dice, the preview sheet, and a die at rest in a well.
 */
import { DIE_GROUPS, dieSkin, previewFrame, restingFrame, type DieId } from '@podpal/core';
import { useFonts } from 'expo-font';
import { useState } from 'react';
import { ScrollView, Text as NativeText, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';

import { SeatBackground } from '@/features/tracker/components/SeatBackground';
import { makeStyles, useTheme } from '@/theme';
import { Button, Icon, Press, Section, Sheet, Text } from '@/ui';
import { elevationStyle } from '@/ui/internal/util';

import { DieView } from './DieView';

const SEATS = [1, 2, 3, 4, 5, 6];
const clock = () => Date.now();

/** The seat card's name and life, in Archivo as on the website: the bold cuts the dice already carry */
const SEAT_FONTS = {
  'Archivo-Seat-800': require('@/assets/fonts/dice/Archivo-800.ttf'),
  'Archivo-Seat-700': require('@/assets/fonts/dice/Archivo-700.ttf'),
};

/** A seat at 40 life, with its player's name (and the deck's, on a deck's Die page) and the die it rolls */
export function SeatCard({ name, sub, die }: { name: string; sub?: string; die: DieId }) {
  const [seatFonts] = useFonts(SEAT_FONTS);
  const styles = useStyles();
  const { colors } = useTheme();
  const ink = { color: colors.metalSilverHi };
  return (
    <View style={styles.seat}>
      <SeatBackground position={1} radius={18} />
      <NativeText style={[styles.seatName, ink, seatFonts && { fontFamily: 'Archivo-Seat-800', fontWeight: 'normal' }]} numberOfLines={1}>
        {name}
      </NativeText>
      {sub ? (
        <NativeText style={[styles.seatSub, ink, seatFonts && { fontFamily: 'Archivo-Seat-700', fontWeight: 'normal' }]} numberOfLines={1}>
          {sub}
        </NativeText>
      ) : null}
      <NativeText style={[styles.seatLife, ink, seatFonts && { fontFamily: 'Archivo-Seat-700', fontWeight: 'normal' }]}>40</NativeText>
      <View style={styles.seatDie} accessible accessibilityLabel={dieSkin(die).name}>
        <DieView width={132} height={132} frame={() => restingFrame(die, 1, 132, 132, 96)} playing={false} />
      </View>
    </View>
  );
}

/** A die at rest, small, in a dark well: the head of a Die row */
export function DieWell({ die, style }: { die: DieId; style?: StyleProp<ViewStyle> }) {
  const styles = useStyles();
  return (
    <View style={[styles.mini, style]}>
      <DieView width={MINI} height={MINI} frame={() => restingFrame(die, dieSkin(die).seat, MINI, MINI, 30)} playing={false} />
    </View>
  );
}

/** A die at rest, bare, for the corner of a deck's art */
export function DieBadge({ die }: { die: DieId }) {
  return (
    <View accessible accessibilityLabel={dieSkin(die).name}>
      <DieView width={BADGE_W} height={BADGE_H} frame={() => restingFrame(die, dieSkin(die).seat, BADGE_W, BADGE_H, 54)} playing={false} />
    </View>
  );
}

/** On, or a lock and Plus: what a tile or a row says under or after a die */
export function DieState({ on, locked }: { on: boolean; locked: boolean }) {
  const styles = useStyles();
  const { colors } = useTheme();
  if (on) {
    return (
      <View style={styles.stateRow}>
        <Icon name="check" size={14} color={colors.accent} />
        <Text variant="caption" color="accent">
          On
        </Text>
      </View>
    );
  }
  if (locked) {
    return (
      <View style={styles.stateRow}>
        <Icon name="lock" size={13} color={colors.textSecondary} />
        <Text variant="caption" color="textSecondary">
          Plus
        </Text>
      </View>
    );
  }
  return null;
}

/** Dice, Tribes and Colour pairs, each a rail of tiles: On on the chosen die, a lock on the ones out of reach */
export function DieRails({ current, locked, onOpen }: { current: DieId | null; locked: (die: DieId) => boolean; onOpen: (die: DieId) => void }) {
  const styles = useStyles();
  return (
    <>
      {DIE_GROUPS.map((group) => (
        <Section key={group.title} title={group.title}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.rail} contentContainerStyle={styles.railContent}>
            {group.dice.map((skin) => {
              const on = skin.id === current;
              return (
                <Press key={skin.id} onPress={() => onOpen(skin.id)} label={skin.name} scale={0.97} style={styles.tile}>
                  <View style={[styles.well, on && styles.wellOn]}>
                    <DieView width={96} height={96} frame={() => restingFrame(skin.id, skin.seat, 96, 96, 63)} playing={false} />
                  </View>
                  <Text variant="label" style={styles.tileName} numberOfLines={1}>
                    {skin.name}
                  </Text>
                  {skin.colours ? (
                    <Text variant="caption" color="textSecondary" style={styles.tileColours} numberOfLines={1}>
                      {skin.colours}
                    </Text>
                  ) : null}
                  <View style={styles.state}>
                    <DieState on={on} locked={!on && locked(skin.id)} />
                  </View>
                </Press>
              );
            })}
          </ScrollView>
        </Section>
      ))}
    </>
  );
}

/** A die playing on a seat, in any seat's colours, with the way to roll it */
export function DiePreview({
  die,
  current,
  locked,
  saving,
  onClose,
  onUse,
}: {
  die: DieId | null;
  /** The die that's On; its sheet says On */
  current: DieId | null;
  locked: boolean;
  saving: boolean;
  onClose: () => void;
  onUse: (die: DieId) => void;
}) {
  const styles = useStyles();
  const [shown, setShown] = useState<DieId | null>(die);
  const [seat, setSeat] = useState(1);
  // A new die opens on its own seat; the sheet keeps the last one while it slides away
  if (die && die !== shown) {
    setShown(die);
    setSeat(dieSkin(die).seat);
  }
  const skin = shown ? dieSkin(shown) : null;

  return (
    <Sheet open={die != null} onClose={onClose} label={skin?.name ?? 'Dice'}>
      {skin ? (
        <View>
          <View style={styles.head}>
            <Text variant="displayS" accessibilityRole="header">
              {skin.name}
            </Text>
            <Text variant="label" color="textTertiary">
              {skin.colours ?? 'Dice'}
            </Text>
          </View>
          <View style={styles.previewSeat}>
            <SeatBackground position={seat} radius={16} />
            <PlayingDie key={`${skin.id}-${seat}`} die={skin.id} seat={seat} />
          </View>
          <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="Seat">
            {SEATS.map((n) => (
              <Press
                key={n}
                onPress={() => setSeat(n)}
                role="radio"
                label={`Seat ${n}`}
                state={{ checked: n === seat }}
                style={[styles.chip, n === seat && styles.chipOn]}
              >
                <SeatBackground position={n} radius={8} />
              </Press>
            ))}
          </View>
          <View style={styles.action}>
            {skin.id === current ? (
              <Button block disabled icon="check">
                On
              </Button>
            ) : locked ? (
              <Button block disabled icon="lock">
                Plus
              </Button>
            ) : (
              <Button block loading={saving} onPress={() => onUse(skin.id)}>
                Use
              </Button>
            )}
          </View>
        </View>
      ) : null}
    </Sheet>
  );
}

/** The preview's die: the roll, the landing and the win, over and over, from when it appeared */
function PlayingDie({ die, seat }: { die: DieId; seat: number }) {
  const styles = useStyles();
  const [start] = useState(clock);
  const [width, setWidth] = useState(0);
  const measure = (event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width);
  return (
    <View style={styles.previewArt} onLayout={measure}>
      <DieView width={width} height={PREVIEW_HEIGHT} frame={(now) => previewFrame(die, now - start, seat, width, PREVIEW_HEIGHT, 96)} playing />
    </View>
  );
}

const PREVIEW_HEIGHT = 200;
const MINI = 44;
const BADGE_W = 100;
const BADGE_H = 85;

const useStyles = makeStyles(({ colors, name, radius, space }) => ({
  seat: { height: 132, marginTop: space[4], marginBottom: space[6], borderRadius: 18, overflow: 'hidden' },
  seatName: { position: 'absolute', left: 18, top: 14, right: 150, fontSize: 18, fontWeight: '800' },
  seatSub: { position: 'absolute', left: 18, top: 38, right: 150, fontSize: 13, fontWeight: '700', opacity: 0.85 },
  seatLife: { position: 'absolute', left: 18, bottom: 4, fontSize: 64, lineHeight: 72, fontWeight: '700' },
  seatDie: { position: 'absolute', right: 4, top: 0, width: 132, height: 132 },
  mini: { width: MINI, height: MINI, borderRadius: 10, backgroundColor: colors.bgCanvas, overflow: 'hidden' },
  rail: { marginHorizontal: -space.gutter },
  railContent: { gap: 10, paddingHorizontal: space.gutter, paddingTop: 2, paddingBottom: 4 },
  tile: { width: 96 },
  well: { height: 96, borderRadius: radius.md, backgroundColor: colors.bgSurface, overflow: 'hidden', ...elevationStyle(name, 1) },
  wellOn: { outlineWidth: 2, outlineColor: colors.accent, outlineStyle: 'solid' },
  tileName: { marginTop: space[2] },
  tileColours: { marginTop: 2 },
  state: { height: 16, marginTop: 4 },
  stateRow: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
  head: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 14 },
  previewSeat: { height: PREVIEW_HEIGHT, borderRadius: 16, overflow: 'hidden' },
  previewArt: { flex: 1 },
  chips: { flexDirection: 'row', gap: space[2], marginTop: 14 },
  chip: { flex: 1, height: 28, borderRadius: radius.sm, overflow: 'hidden' },
  chipOn: { outlineWidth: 2, outlineColor: colors.textPrimary, outlineOffset: 2, outlineStyle: 'solid' },
  action: { marginTop: 18 },
}));
