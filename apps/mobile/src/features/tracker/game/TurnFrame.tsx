/**
 * A seat while turn timers are on, laid over its card in the player's own frame: a white
 * frame and glow on whoever's turn it is and a dim on everyone else, and a clock on the
 * player's own edge. Whose turn it is shows this turn large and their total; the others
 * show their total. Tapping another seat's clock gives that seat the turn.
 * Sizes and colours are Milo's (turn_timers.mjs in the design repo).
 */
import { formatTurnTime, turnTime, type TurnClock } from '@podpal/core';
import { Timer } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';

import { useSecondTick } from '@/features/tracker/game/secondTick';
import { COUNTERS_NARROW } from '@/features/tracker/layout';

/** A seat shallower than this takes the smaller clock */
const TIGHT_BELOW = 170;

export function TurnFrame({
  clock,
  position,
  active,
  out,
  showClock,
  counters = false,
  onTake,
}: {
  /** It is this seat's turn */
  active: boolean;
  /** The player is out: their clock fades */
  out: boolean;
  /** The turn clocks, and this seat's place in them: the times are drawn from them on every tick */
  clock: TurnClock;
  position: number;
  /** False while the seat's commander damage panel is open */
  showClock: boolean;
  /** The seat shows counters: on a narrow seat the clock drops its Total word, and the turn's clock its total */
  counters?: boolean;
  /** The clock tapped: it is this seat's turn */
  onTake: () => void;
}) {
  const { turn, total } = turnTime(clock, position, useSecondTick());
  const [tight, setTight] = useState(false);
  const [narrow, setNarrow] = useState(false);
  const measure = (event: LayoutChangeEvent) => {
    setTight(event.nativeEvent.layout.height < TIGHT_BELOW);
    setNarrow(event.nativeEvent.layout.width <= COUNTERS_NARROW);
  };
  const squeeze = counters && narrow;

  return (
    <View style={styles.layer} pointerEvents="box-none" onLayout={measure}>
      <View style={[styles.frame, active ? styles.on : styles.dim]} pointerEvents="none" />
      {showClock ? (
        <View style={[styles.edge, { bottom: tight ? 5 : 7 }]} pointerEvents="box-none">
          {active ? (
            <View style={[styles.clock, styles.clockOn, tight && styles.clockOnTight]} accessibilityLabel={`Turn ${formatTurnTime(turn ?? 0)}, total ${formatTurnTime(total)}`}>
              <Timer color="#15161a" size={tight ? 15 : 17} strokeWidth={2.5} />
              <Text style={[styles.text, styles.textOn, styles.now, tight && styles.nowTight]}>{formatTurnTime(turn ?? 0)}</Text>
              {!squeeze && (
                <>
                  <View style={styles.sep} />
                  <Text style={[styles.text, styles.textOn, styles.label, styles.labelOn, tight && styles.textTight]}>Total</Text>
                  <Text style={[styles.text, styles.textOn, tight && styles.textTight]}>{formatTurnTime(total)}</Text>
                </>
              )}
            </View>
          ) : (
            <Pressable
              onPress={onTake}
              disabled={out}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={`Total ${formatTurnTime(total)}`}
              style={({ pressed }) => [styles.clock, tight && styles.clockTight, out && styles.out, pressed && styles.pressed]}
            >
              {!squeeze && <Text style={[styles.text, styles.label, tight && styles.textTight]}>Total</Text>}
              <Text style={[styles.text, tight && styles.textTight]}>{formatTurnTime(total)}</Text>
            </Pressable>
          )}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  layer: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  frame: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderRadius: 16 },
  dim: { backgroundColor: 'rgba(0, 0, 0, 0.24)' },
  on: { boxShadow: 'inset 0 0 0 4px #FFFFFF, 0 0 18px 4px rgba(255, 255, 255, 0.55)' },
  // The player's own edge, the clock centred on it
  edge: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  clock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    height: 28,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: 'rgba(0, 0, 0, 0.32)',
  },
  clockTight: { height: 24, paddingHorizontal: 10 },
  clockOn: { height: 34, paddingHorizontal: 14, borderRadius: 17, backgroundColor: '#FFFFFF', boxShadow: '0 3px 10px rgba(0, 0, 0, 0.35)' },
  clockOnTight: { height: 28, paddingHorizontal: 12 },
  text: { color: 'rgba(255, 255, 255, 0.92)', fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'] },
  textTight: { fontSize: 12 },
  textOn: { color: '#15161a' },
  label: { fontWeight: '500', opacity: 0.75 },
  labelOn: { opacity: 0.6 },
  now: { fontSize: 20, fontWeight: '800', letterSpacing: -0.2 },
  nowTight: { fontSize: 17 },
  sep: { width: 1, height: 16, backgroundColor: 'rgba(0, 0, 0, 0.2)' },
  out: { opacity: 0.55 },
  pressed: { opacity: 0.8 },
});
