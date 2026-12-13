import { authSetDiceMutation } from '@podpal/api-client/query';
import { canPickDie, DIE_GROUPS, dieOf, dieSkin, previewFrame, restingFrame, type DieId } from '@podpal/core';
import { useMutation } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { Redirect, Stack } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text as NativeText, View, type LayoutChangeEvent } from 'react-native';

import { DieView } from '@/features/dice/DieView';
import { SeatBackground } from '@/features/tracker/components/SeatBackground';
import { useAuth } from '@/lib/auth/AuthProvider';
import { makeStyles, useTheme } from '@/theme';
import { Button, Icon, Press, Screen, Section, Sheet, showToast, Text } from '@/ui';
import { elevationStyle } from '@/ui/internal/util';

const SEATS = [1, 2, 3, 4, 5, 6];
const clock = () => Date.now();

/** The seat card's name and life, in Archivo as on the website: the bold cuts the dice already carry */
const SEAT_FONTS = {
  'Archivo-Seat-800': require('@/assets/fonts/dice/Archivo-800.ttf'),
  'Archivo-Seat-700': require('@/assets/fonts/dice/Archivo-700.ttf'),
};

/** Customize: what a player puts on their own seat. For now, the die they roll for first player. */
export default function CustomizeScreen() {
  const [seatFonts] = useFonts(SEAT_FONTS);
  const styles = useStyles();
  const { colors } = useTheme();
  const { player, refreshPlayer } = useAuth();
  const [open, setOpen] = useState<DieId | null>(null);

  const save = useMutation({
    ...authSetDiceMutation(),
    onSuccess: async () => {
      await refreshPlayer();
      setOpen(null);
    },
    onError: () => showToast("Couldn't save"),
  });

  if (!player) return <Redirect href="/me/settings" />;
  const mine = dieOf(player.dice);
  const picker = { hasPlus: player.has_plus === true, current: player.dice };

  return (
    <Screen contentStyle={styles.content}>
      <Stack.Screen options={{ title: '' }} />
      <Text variant="displayL" accessibilityRole="header">
        Customize
      </Text>

      <View style={styles.seat}>
        <SeatBackground position={1} radius={18} />
        <NativeText style={[styles.seatName, { color: colors.metalSilverHi }, seatFonts && { fontFamily: 'Archivo-Seat-800', fontWeight: 'normal' }]} numberOfLines={1}>
          {player.name}
        </NativeText>
        <NativeText style={[styles.seatLife, { color: colors.metalSilverHi }, seatFonts && { fontFamily: 'Archivo-Seat-700', fontWeight: 'normal' }]}>40</NativeText>
        <View style={styles.seatDie} accessible accessibilityLabel={dieSkin(mine).name}>
          <DieView width={132} height={132} frame={() => restingFrame(mine, 1, 132, 132, 96)} playing={false} />
        </View>
      </View>

      {DIE_GROUPS.map((group) => (
        <Section key={group.title} title={group.title}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.rail} contentContainerStyle={styles.railContent}>
            {group.dice.map((skin) => {
              const on = skin.id === mine;
              const locked = !canPickDie(skin.id, picker);
              return (
                <Press key={skin.id} onPress={() => setOpen(skin.id)} label={skin.name} scale={0.97} style={styles.tile}>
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
                    {on ? (
                      <>
                        <Icon name="check" size={14} color={colors.accent} />
                        <Text variant="caption" color="accent">
                          On
                        </Text>
                      </>
                    ) : locked ? (
                      <>
                        <Icon name="lock" size={13} color={colors.textSecondary} />
                        <Text variant="caption" color="textSecondary">
                          Plus
                        </Text>
                      </>
                    ) : null}
                  </View>
                </Press>
              );
            })}
          </ScrollView>
        </Section>
      ))}

      <DiePreview
        die={open}
        mine={mine}
        locked={open != null && !canPickDie(open, picker)}
        saving={save.isPending}
        onClose={() => setOpen(null)}
        onUse={(die) => save.mutate({ body: { dice: die } })}
      />
    </Screen>
  );
}

/** A die playing on a seat, in any seat's colours, with the way to roll it */
function DiePreview({
  die,
  mine,
  locked,
  saving,
  onClose,
  onUse,
}: {
  die: DieId | null;
  mine: DieId;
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
            {skin.id === mine ? (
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

const useStyles = makeStyles(({ colors, name, radius, space }) => ({
  content: { paddingBottom: space[8] },
  seat: { height: 132, marginTop: space[4], marginBottom: space[6], borderRadius: 18, overflow: 'hidden' },
  seatName: { position: 'absolute', left: 18, top: 14, right: 150, fontSize: 18, fontWeight: '800' },
  seatLife: { position: 'absolute', left: 18, bottom: 4, fontSize: 64, lineHeight: 72, fontWeight: '700' },
  seatDie: { position: 'absolute', right: 4, top: 0, width: 132, height: 132 },
  rail: { marginHorizontal: -space.gutter },
  railContent: { gap: 10, paddingHorizontal: space.gutter, paddingTop: 2, paddingBottom: 4 },
  tile: { width: 96 },
  well: { height: 96, borderRadius: radius.md, backgroundColor: colors.bgSurface, overflow: 'hidden', ...elevationStyle(name, 1) },
  wellOn: { outlineWidth: 2, outlineColor: colors.accent, outlineStyle: 'solid' },
  tileName: { marginTop: space[2] },
  tileColours: { marginTop: 2 },
  state: { flexDirection: 'row', alignItems: 'center', gap: space[1], height: 16, marginTop: 4 },
  head: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 14 },
  previewSeat: { height: PREVIEW_HEIGHT, borderRadius: 16, overflow: 'hidden' },
  previewArt: { flex: 1 },
  chips: { flexDirection: 'row', gap: space[2], marginTop: 14 },
  chip: { flex: 1, height: 28, borderRadius: radius.sm, overflow: 'hidden' },
  chipOn: { outlineWidth: 2, outlineColor: colors.textPrimary, outlineOffset: 2, outlineStyle: 'solid' },
  action: { marginTop: 18 },
}));
