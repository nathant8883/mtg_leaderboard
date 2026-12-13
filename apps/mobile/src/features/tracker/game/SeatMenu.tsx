/**
 * The seat menu and a seat's counters (Milo's seat menu; the website's SeatMenu.tsx), drawn in
 * the seat's own frame over its card, so they read for its player at every facing.
 *
 * The menu, held open on a seat, covers it: from the edge away from the player, Alt win and
 * Concede, the chosen counter with − and +, then the counters' tabs. It is padded clear of the
 * centre button (seatMenuRoom in @podpal/core). Counters above zero show as chips in the corners
 * of the player's own edge: poison, energy and experience in one, the Monarch and the Initiative
 * in the other, stacking up a row when the edge beside the turn clock runs out.
 *
 * Sizes and colours are the website's (the SEAT MENU block in its index.css): the live game's
 * own v1 look.
 */
import { counterOf, POISON_LETHAL, SEAT_COUNTERS, SEAT_MENU_TIGHT, type GameCounter, type PlayerGameState, type SeatMenuRoom } from '@podpal/core';
import { Castle, Crown, Droplet, Flag, Sparkle, Trophy, Zap, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View, type LayoutChangeEvent, type ViewStyle } from 'react-native';

import { HoldButton } from '@/features/tracker/game/HoldButton';
import { seatChipsWidth } from '@/features/tracker/layout';

/** Each counter's glyph and tint */
const COUNTER_LOOK: Record<GameCounter, { Icon: LucideIcon; tint: string }> = {
  poison: { Icon: Droplet, tint: '#4ade80' },
  energy: { Icon: Zap, tint: '#facc15' },
  experience: { Icon: Sparkle, tint: '#7dd3fc' },
};

/** A seat this small (in its player's frame) draws the menu and the chips at their tight size */
const isTight = (width: number, height: number) => height < SEAT_MENU_TIGHT.height || width < SEAT_MENU_TIGHT.width;

function useSize() {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const measure = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setSize((prev) => (prev && prev.width === width && prev.height === height ? prev : { width, height }));
  };
  return { size, measure };
}

export function SeatMenu({
  state,
  monarch,
  initiative,
  counter,
  onCounter,
  onChange,
  onHolder,
  onAltWin,
  onConcede,
  room,
}: {
  state: PlayerGameState;
  monarch: boolean;
  initiative: boolean;
  /** The counter in the middle, with − and + */
  counter: GameCounter;
  onCounter: (counter: GameCounter) => void;
  onChange: (counter: GameCounter, delta: number) => void;
  onHolder: (holder: 'monarch' | 'initiative') => void;
  onAltWin: () => void;
  onConcede: () => void;
  room: SeatMenuRoom;
}) {
  const { size, measure } = useSize();
  const tight = size ? isTight(size.width, size.height) : false;
  const look = COUNTER_LOOK[counter];
  const actIcon = 17;
  const tabIcon = tight ? 14 : 17;

  return (
    <View style={styles.menu} onLayout={measure}>
      {size && (
        <View style={[styles.body, { paddingTop: room.top, paddingBottom: room.bottom }, tight && styles.bodyTight]}>
          <View style={[styles.row, tight && styles.rowTight]}>
            <Pressable
              accessibilityRole="button"
              onPress={onAltWin}
              style={({ pressed }) => [styles.act, styles.alt, tight && styles.actTight, pressed && styles.pressed]}
            >
              {!tight && <Trophy color={ALT_INK} size={actIcon} />}
              <Text style={[styles.actText, styles.altText, tight && styles.actTextTight]}>Alt win</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={onConcede}
              style={({ pressed }) => [styles.act, tight && styles.actTight, pressed && styles.pressed]}
            >
              {!tight && <Flag color="#FFFFFF" size={actIcon} />}
              <Text style={[styles.actText, tight && styles.actTextTight]}>Concede</Text>
            </Pressable>
          </View>

          <View style={styles.mid}>
            <HoldButton
              accessibilityLabel="Less"
              onStep={() => onChange(counter, -1)}
              style={[styles.step, tight && styles.stepTight]}
              activeStyle={styles.stepActive}
            >
              <Text style={[styles.stepText, tight && styles.stepTextTight]}>−</Text>
            </HoldButton>
            <View style={[styles.value, tight && styles.valueTight]}>
              <look.Icon color={look.tint} size={tight ? 20 : 28} />
              <Text style={[styles.valueText, tight && styles.valueTextTight]}>{counterOf(state, counter)}</Text>
            </View>
            <HoldButton
              accessibilityLabel="More"
              onStep={() => onChange(counter, 1)}
              style={[styles.step, tight && styles.stepTight]}
              activeStyle={styles.stepActive}
            >
              <Text style={[styles.stepText, tight && styles.stepTextTight]}>+</Text>
            </HoldButton>
          </View>

          <View style={[styles.row, tight && styles.rowTight]}>
            {SEAT_COUNTERS.map((key) => {
              const { Icon, tint } = COUNTER_LOOK[key];
              const selected = key === counter;
              return (
                <Pressable
                  key={key}
                  accessibilityRole="button"
                  accessibilityLabel={key}
                  accessibilityState={{ selected }}
                  onPress={() => onCounter(key)}
                  style={[styles.tab, tight && styles.tabTight, selected && styles.tabSelected]}
                >
                  <Icon color={tint} size={tabIcon} />
                  <Text style={[styles.tabText, tight && styles.tabTextTight]}>{counterOf(state, key)}</Text>
                </Pressable>
              );
            })}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Monarch"
              accessibilityState={{ selected: monarch }}
              onPress={() => onHolder('monarch')}
              style={[styles.tab, tight && styles.tabTight, monarch && styles.monarch]}
            >
              <Crown color={monarch ? MONARCH_INK : '#FFFFFF'} size={tabIcon} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Initiative"
              accessibilityState={{ selected: initiative }}
              onPress={() => onHolder('initiative')}
              style={[styles.tab, tight && styles.tabTight, initiative && styles.initiative]}
            >
              <Castle color={initiative ? INITIATIVE_INK : '#FFFFFF'} size={tabIcon} />
            </Pressable>
          </View>
        </View>
      )}
    </View>
  );
}

/** Whether a seat has anything to show as chips */
export function hasSeatCounters(state: PlayerGameState, monarch: boolean, initiative: boolean) {
  return monarch || initiative || SEAT_COUNTERS.some((key) => counterOf(state, key) > 0);
}

export function SeatCounters({
  state,
  monarch,
  initiative,
  room,
  clock,
}: {
  state: PlayerGameState;
  monarch: boolean;
  initiative: boolean;
  room: SeatMenuRoom;
  /** The seat's turn clock, which the chips keep clear of: the turn's (wide) or a waiting one */
  clock: 'active' | 'waiting' | null;
}) {
  const { size, measure } = useSize();
  const counts = SEAT_COUNTERS.filter((key) => counterOf(state, key) > 0);
  const show = size !== null && (counts.length > 0 || monarch || initiative);

  let groups = null;
  if (show) {
    const tight = isTight(size.width, size.height);
    const maxWidth = seatChipsWidth(size.width, clock);
    const group = (side: 'left' | 'right'): ViewStyle => ({
      [side]: 8,
      bottom: room.chipsLift === side ? room.bottom : 7,
      maxWidth,
      gap: tight ? 4 : 6,
    });
    const chip = [styles.chip, tight && styles.chipTight];
    const chipText = [styles.chipText, tight && styles.chipTextTight];
    const icon = tight ? 13 : 15;
    groups = (
      <>
        {counts.length > 0 && (
          <View style={[styles.chips, group('left')]}>
            {counts.map((key) => {
              const { Icon, tint } = COUNTER_LOOK[key];
              const lethal = key === 'poison' && counterOf(state, key) >= POISON_LETHAL;
              return (
                <View key={key} style={[chip, lethal && styles.lethal]}>
                  <Icon color={lethal ? '#FFFFFF' : tint} size={icon} />
                  <Text style={chipText} numberOfLines={1}>
                    {counterOf(state, key)}
                  </Text>
                </View>
              );
            })}
          </View>
        )}
        {(monarch || initiative) && (
          <View style={[styles.chips, styles.chipsRight, group('right')]}>
            {monarch && (
              <View style={[chip, styles.monarch]} accessibilityLabel="Monarch">
                <Crown color={MONARCH_INK} size={icon} />
              </View>
            )}
            {initiative && (
              <View style={[chip, styles.initiative]} accessibilityLabel="Initiative">
                <Castle color={INITIATIVE_INK} size={icon} />
              </View>
            )}
          </View>
        )}
      </>
    );
  }

  return (
    <View style={styles.counters} pointerEvents="none" onLayout={measure}>
      {groups}
    </View>
  );
}

const ALT_INK = '#1c1305';
const MONARCH_INK = '#1c1305';
const INITIATIVE_INK = '#062420';
const GOLD = 'linear-gradient(135deg, #fcd34d 0%, #f59e0b 100%)';
const TEAL = 'linear-gradient(135deg, #5eead4 0%, #14b8a6 100%)';

const styles = StyleSheet.create({
  menu: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: 16,
    backgroundColor: 'rgba(14, 14, 18, 0.985)',
    boxShadow: 'inset 0 0 0 2px rgba(255, 255, 255, 0.18)',
  },
  counters: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderRadius: 16 },
  body: { flex: 1, flexDirection: 'column', justifyContent: 'space-between', paddingHorizontal: 10 },
  bodyTight: { paddingHorizontal: 6 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  rowTight: { gap: 4 },
  act: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 34,
    paddingHorizontal: 14,
    borderRadius: 17,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  actTight: { height: 28, paddingHorizontal: 10, gap: 4 },
  alt: { backgroundImage: GOLD, boxShadow: '0 2px 10px rgba(245, 158, 11, 0.35)' },
  actText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  actTextTight: { fontSize: 12 },
  altText: { color: ALT_INK },
  pressed: { opacity: 0.8 },
  mid: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  step: { width: 64, height: 48, alignItems: 'center', justifyContent: 'center', opacity: 0.75 },
  stepTight: { width: 44, height: 40 },
  stepActive: { opacity: 1 },
  stepText: { color: '#FFFFFF', fontSize: 34, lineHeight: 40, fontWeight: '300' },
  stepTextTight: { fontSize: 28, lineHeight: 34 },
  value: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  valueTight: { gap: 5 },
  valueText: { color: '#FFFFFF', fontSize: 46, lineHeight: 50, fontWeight: '800', fontVariant: ['tabular-nums'] },
  valueTextTight: { fontSize: 34, lineHeight: 38 },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    height: 36,
    minWidth: 44,
    paddingHorizontal: 8,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  tabTight: { height: 30, minWidth: 28, paddingHorizontal: 4, borderRadius: 8, gap: 2 },
  tabSelected: { backgroundColor: 'rgba(255, 255, 255, 0.16)', boxShadow: 'inset 0 0 0 2px #FFFFFF' },
  tabText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700', fontVariant: ['tabular-nums'] },
  tabTextTight: { fontSize: 12 },
  monarch: { backgroundImage: GOLD },
  initiative: { backgroundImage: TEAL },
  // The chips: they stack up a row once the edge beside the turn clock runs out
  chips: { position: 'absolute', flexDirection: 'row', flexWrap: 'wrap-reverse' },
  chipsRight: { justifyContent: 'flex-end' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 26,
    paddingHorizontal: 9,
    borderRadius: 13,
    backgroundColor: 'rgba(0, 0, 0, 0.36)',
  },
  chipTight: { height: 22, paddingHorizontal: 7, gap: 3 },
  chipText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700', fontVariant: ['tabular-nums'] },
  chipTextTight: { fontSize: 12 },
  lethal: { backgroundColor: '#ef4444' },
});
