/**
 * The live game's menu, as the web tracker has it: four pills that fan out on the diagonals
 * round the centre button (the clock top left, End Game top right, Exit Game bottom left,
 * Re-roll bottom right), over a dimmed table. Sizes, colours and timings are the web's
 * (apps/web/src/index.css, "RADIAL MENU STYLES").
 */
import { Clock, Dices } from 'lucide-react-native';
import { useEffect, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';

import { formatDuration } from '@/features/tracker/layout';

/** The web's open and close: the button spins, then the pills come out; closing, they go in */
export const MENU_SPIN_MS = 350;
export const MENU_CLOSE_MS = 250;
const OUT_MS = 300;
const OUT_STAGGER_MS = 50;
const IN_MS = 200;
const IN_STAGGER_MS = 30;
const OVERSHOOT = Easing.bezier(0.34, 1.56, 0.64, 1);
const EASE_IN = Easing.bezier(0.42, 0, 1, 1);

export type MenuState = 'closed' | 'spinning' | 'open' | 'closing';

// Where each pill comes to rest from the centre, and how it is turned: tangent to a circle
const PLACES = [
  { x: -70, y: -60, rotate: '-45deg' },
  { x: 70, y: -60, rotate: '45deg' },
  { x: -70, y: 60, rotate: '45deg' },
  { x: 70, y: 60, rotate: '-45deg' },
] as const;

const PURPLE = 'linear-gradient(135deg, rgba(102, 126, 234, 0.95) 0%, rgba(118, 75, 162, 0.95) 100%)';
const DARK = 'linear-gradient(135deg, rgba(45, 45, 55, 0.95) 0%, rgba(30, 30, 40, 0.95) 100%)';
const GOLD = 'linear-gradient(135deg, rgba(255, 215, 0, 0.95) 0%, rgba(255, 140, 0, 0.95) 100%)';

function Pill({
  index,
  state,
  background,
  label,
  onPress,
  children,
}: {
  index: number;
  state: MenuState;
  background: string;
  label?: string;
  onPress?: () => void;
  children: ReactNode;
}) {
  const shown = useSharedValue(0);
  const place = PLACES[index];

  useEffect(() => {
    if (state === 'open') {
      shown.set(withDelay(index * OUT_STAGGER_MS, withTiming(1, { duration: OUT_MS, easing: OVERSHOOT })));
    } else if (state === 'closing') {
      shown.set(withDelay(index * IN_STAGGER_MS, withTiming(0, { duration: IN_MS, easing: EASE_IN })));
    } else if (state === 'closed') {
      shown.set(0);
    }
  }, [state, index, shown]);

  const motion = useAnimatedStyle(() => {
    const p = shown.get();
    return {
      opacity: Math.min(1, Math.max(0, p)),
      transform: [{ translateX: place.x * p }, { translateY: place.y * p }, { scale: Math.max(0, p) }, { rotate: place.rotate }],
    };
  });

  return (
    <Animated.View style={[styles.pillPlace, motion]} pointerEvents={state === 'open' ? 'auto' : 'none'}>
      <Pressable
        accessibilityRole={onPress ? 'button' : 'text'}
        accessibilityLabel={label}
        disabled={!onPress}
        onPress={onPress}
        style={({ pressed }) => [styles.pill, { backgroundImage: background }, pressed && styles.pressed]}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}

export function RadialMenu({
  state,
  seconds,
  onDismiss,
  onEndGame,
  onExitGame,
  onReroll,
}: {
  state: MenuState;
  seconds: number;
  onDismiss: () => void;
  onEndGame: () => void;
  onExitGame: () => void;
  onReroll: () => void;
}) {
  if (state === 'closed' || state === 'spinning') return null;
  return (
    <>
      <Pressable style={styles.backdrop} onPress={onDismiss} accessibilityLabel="Close menu" />
      <View style={styles.centre} pointerEvents="box-none">
        <Pill index={0} state={state} background={DARK} label={`Time ${formatDuration(seconds)}`}>
          <Clock color="#FFFFFF" size={14} style={styles.clockIcon} />
          <Text style={[styles.pillText, styles.tabular]}>{formatDuration(seconds)}</Text>
        </Pill>
        <Pill index={1} state={state} background={PURPLE} label="End Game" onPress={onEndGame}>
          <Text style={styles.pillText}>End Game</Text>
        </Pill>
        <Pill index={2} state={state} background={PURPLE} label="Exit Game" onPress={onExitGame}>
          <Text style={styles.pillText}>Exit Game</Text>
        </Pill>
        <Pill index={3} state={state} background={GOLD} label="Re-roll" onPress={onReroll}>
          <Dices color="#1a1b1e" size={16} />
          <Text style={[styles.pillText, styles.rerollText]}>Re-roll</Text>
        </Pill>
      </View>
    </>
  );
}

/** The centre button's spin as the menu opens: one turn over MENU_SPIN_MS */
export function useMenuSpin(state: MenuState): SharedValue<number> {
  const turn = useSharedValue(0);
  useEffect(() => {
    if (state === 'spinning') {
      turn.set(0);
      turn.set(withTiming(360, { duration: MENU_SPIN_MS, easing: Easing.inOut(Easing.ease) }));
    } else if (state === 'closed') {
      turn.set(0);
    }
  }, [state, turn]);
  return turn;
}

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0, 0, 0, 0.5)', zIndex: 18 },
  centre: { position: 'absolute', top: '50%', left: '50%', width: 0, height: 0, zIndex: 19, alignItems: 'center', justifyContent: 'center' },
  // Wide enough that a label never wraps; the pill itself is only as wide as its label
  pillPlace: { position: 'absolute', width: 200, alignItems: 'center' },
  pill: {
    minWidth: 110,
    paddingVertical: 12,
    paddingHorizontal: 22,
    borderRadius: 25,
    borderWidth: 1,
    borderColor: 'rgba(143, 211, 244, 0.3)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    boxShadow: '0 4px 15px rgba(0, 0, 0, 0.4), 0 0 10px rgba(102, 126, 234, 0.3)',
  },
  pressed: { opacity: 0.9 },
  pillText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
  tabular: { fontVariant: ['tabular-nums'] },
  rerollText: { color: '#1a1b1e', fontWeight: '700' },
  clockIcon: { opacity: 0.8 },
});
