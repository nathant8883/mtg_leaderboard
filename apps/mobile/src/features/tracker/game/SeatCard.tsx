/**
 * One player's seat during the game. The whole card is rotated 180° for the
 * top row (a single transform; everything inside follows it).
 *
 * Modes: first-player pick (tap / dice), life, and commander damage, where the
 * tracking player's seat shows the panel and every opponent's seat counts the
 * damage their commander has dealt.
 */
import { getSeatColor, type DieState, type PlayerGameState, type PlayerSlot } from '@podpal/core';
import { Crown, Flag, Heart, Skull } from 'lucide-react-native';
import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  Easing,
  FadeIn,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  type EntryAnimationsValues,
} from 'react-native-reanimated';

import { FILL, ROTATED, trackerColors } from '@/features/tracker/components/primitives';
import { SeatBackground } from '@/features/tracker/components/SeatBackground';
import { HoldButton } from '@/features/tracker/game/HoldButton';
import { colors, fontSizes, radii, spacing } from '@/features/tracker/liveGameTheme';

/** Swipe distance (pt) and speed (pt/s) that enter commander damage, as on web */
const SWIPE_DISTANCE = 60;
const SWIPE_VELOCITY = 300;

export type SeatMode =
  | { type: 'firstPlayer'; die?: DieState; canPick: boolean }
  | { type: 'life'; delta?: number }
  | { type: 'commanderTracking'; shakeKey: number }
  | { type: 'commanderOpponent'; damage: number; lethal: boolean; delta?: number };

export interface SeatCardProps {
  player: PlayerSlot;
  state: PlayerGameState;
  rotated: boolean;
  mode: SeatMode;
  isFirstPlayer: boolean;
  /** Registered players still alive who could have made the kill */
  killers: PlayerSlot[];
  killDisplay: string;
  scoopPhrase: string;
  onLife: (delta: number, isHold: boolean) => void;
  onCommanderDamage: (delta: number, isHold: boolean) => void;
  onEnterCommander: () => void;
  onExitCommander: () => void;
  onPickFirst: () => void;
  onRevive: () => void;
  onKiller: (playerId: string) => void;
  onScoop: () => void;
  onForceEliminate: () => void;
}

export function SeatCard(props: SeatCardProps) {
  const { player, state, rotated, mode, isFirstPlayer, onEnterCommander } = props;
  const canSwipe = mode.type === 'life' && !state.eliminated;

  const swipe = usePanGesture({
    enabled: canSwipe,
    disableReanimated: true,
    runOnJS: true,
    activeOffsetX: [-12, 12],
    failOffsetY: [-20, 20],
    onDeactivate: (event) => {
      if (event.canceled) return;
      if (Math.abs(event.translationX) > SWIPE_DISTANCE && Math.abs(event.velocityX) > SWIPE_VELOCITY) {
        onEnterCommander();
      }
    },
  });

  return (
    <GestureDetector gesture={swipe}>
      <View style={[styles.card, rotated && ROTATED]} accessibilityLabel={player.playerName}>
        <SeatBackground position={player.position} />
        {mode.type === 'commanderTracking' && <View style={styles.trackingDim} />}

        <Header {...props} />

        {mode.type === 'life' && <LifeCounter {...props} delta={mode.delta} />}
        {mode.type === 'commanderOpponent' && <CommanderCounter {...props} mode={mode} />}
        {mode.type === 'commanderTracking' && <CommanderPanel {...props} shakeKey={mode.shakeKey} />}
        {mode.type === 'firstPlayer' && <FirstPlayerOverlay {...props} mode={mode} />}

        {isFirstPlayer && mode.type !== 'firstPlayer' && (
          <View style={styles.crown} accessibilityLabel="First player">
            <Crown color={trackerColors.gold} size={16} />
          </View>
        )}

        {state.eliminated && mode.type !== 'commanderTracking' && <EliminationOverlay {...props} />}
      </View>
    </GestureDetector>
  );
}

function Header({ player, state, mode, onEnterCommander }: SeatCardProps) {
  const tappable = mode.type === 'life' && !state.eliminated;
  return (
    <View style={styles.header} pointerEvents="box-none">
      <Pressable onPress={onEnterCommander} disabled={!tappable} accessibilityRole="button" hitSlop={6}>
        <Text style={styles.name} numberOfLines={1}>
          {player.playerName}
        </Text>
      </Pressable>
      <Text style={styles.deck} numberOfLines={1}>
        {player.deckName}
      </Text>
      {player.borrowedFromPlayerName ? <Text style={styles.borrowed}>Borrowed</Text> : null}
    </View>
  );
}

/** Pops the number whenever `value` changes */
function usePop(value: number) {
  const scale = useSharedValue(1);
  useEffect(() => {
    scale.set(withSequence(withTiming(1.12, { duration: 70 }), withSpring(1, { damping: 12, stiffness: 300 })));
  }, [value, scale]);
  return useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
}

function SideButtons({
  disabled,
  delta,
  onStep,
  holdDelay,
  repeatInterval,
  label,
}: {
  disabled: boolean;
  delta?: number;
  onStep: (sign: 1 | -1, isHold: boolean) => void;
  holdDelay?: number;
  repeatInterval?: number;
  label: string;
}) {
  return (
    <>
      <HoldButton
        accessibilityLabel={`${label} down`}
        disabled={disabled}
        holdDelay={holdDelay}
        repeatInterval={repeatInterval}
        onStep={(isHold) => onStep(-1, isHold)}
        style={[styles.side, styles.sideLeft, disabled && styles.sideDisabled]}
        activeStyle={styles.sideActive}
      >
        <Text style={styles.sideText}>{delta !== undefined && delta < 0 ? delta : '−'}</Text>
      </HoldButton>
      <HoldButton
        accessibilityLabel={`${label} up`}
        disabled={disabled}
        holdDelay={holdDelay}
        repeatInterval={repeatInterval}
        onStep={(isHold) => onStep(1, isHold)}
        style={[styles.side, styles.sideRight, disabled && styles.sideDisabled]}
        activeStyle={styles.sideActive}
      >
        <Text style={styles.sideText}>{delta !== undefined && delta > 0 ? `+${delta}` : '+'}</Text>
      </HoldButton>
    </>
  );
}

function LifeCounter({ state, onLife, delta }: SeatCardProps & { delta?: number }) {
  const pop = usePop(state.life);
  return (
    <>
      <View style={styles.center} pointerEvents="none">
        <Animated.Text style={[styles.total, pop]} accessibilityLabel={`Life ${state.life}`}>
          {state.life}
        </Animated.Text>
      </View>
      <SideButtons
        label="Life"
        disabled={state.eliminated}
        delta={delta}
        onStep={(sign, isHold) => onLife(sign * (isHold ? 10 : 1), isHold)}
      />
    </>
  );
}

function CommanderCounter({
  onCommanderDamage,
  mode,
}: SeatCardProps & { mode: Extract<SeatMode, { type: 'commanderOpponent' }> }) {
  const pop = usePop(mode.damage);
  const pulse = useSharedValue(1);

  useEffect(() => {
    if (mode.lethal) {
      pulse.set(withRepeat(withSequence(withTiming(1.08, { duration: 750 }), withTiming(1, { duration: 750 })), -1));
    } else {
      cancelAnimation(pulse);
      pulse.set(1);
    }
  }, [mode.lethal, pulse]);

  const pulseStyle = useAnimatedStyle(() => ({ transform: [{ scale: pulse.get() }] }));

  return (
    <>
      <View style={styles.center} pointerEvents="none">
        <Animated.View style={pulseStyle}>
          <Animated.Text
            style={[styles.total, mode.lethal && styles.lethal, pop]}
            accessibilityLabel={`Commander damage ${mode.damage}`}
          >
            {mode.damage}
          </Animated.Text>
        </Animated.View>
      </View>
      <SideButtons
        label="Commander damage"
        disabled={false}
        delta={mode.delta}
        holdDelay={1000}
        repeatInterval={1000}
        onStep={(sign, isHold) => onCommanderDamage(sign * (isHold ? 5 : 1), isHold)}
      />
    </>
  );
}

/** Slide-and-roll in from the left (web's swipeTransition), within the seat's own rotation */
const swipeIn = (values: EntryAnimationsValues) => {
  'worklet';
  const config = { duration: 450, easing: Easing.bezier(0.22, 0.61, 0.36, 1) };
  return {
    initialValues: {
      opacity: 0,
      transform: [{ perspective: 800 }, { translateX: -values.targetWidth }, { rotateY: '-90deg' }],
    },
    animations: {
      opacity: withTiming(1, config),
      transform: [{ perspective: 800 }, { translateX: withTiming(0, config) }, { rotateY: withTiming('0deg', config) }],
    },
  };
};

function CommanderPanel({ onExitCommander, onForceEliminate, shakeKey }: SeatCardProps & { shakeKey: number }) {
  const shake = useSharedValue(0);
  useEffect(() => {
    if (shakeKey === 0) return;
    shake.set(
      withSequence(
        withTiming(-1.5, { duration: 30 }),
        withRepeat(withSequence(withTiming(1.5, { duration: 30 }), withTiming(-1.5, { duration: 30 })), 4),
        withTiming(0, { duration: 30 }),
      ),
    );
  }, [shakeKey, shake]);
  const shakeStyle = useAnimatedStyle(() => ({ transform: [{ translateY: shake.get() }] }));

  return (
    <Animated.View entering={swipeIn} style={styles.commanderPanel}>
      <Animated.View style={[styles.commanderContent, shakeStyle]}>
        <Pressable onPress={onExitCommander} accessibilityRole="button" style={styles.commanderTitleBox}>
          <Text style={styles.commanderTitle}>Commander</Text>
          <Text style={styles.commanderTitle}>Damage</Text>
        </Pressable>
        <Pressable onPress={onExitCommander} accessibilityRole="button" style={styles.returnBtn}>
          <Text style={styles.returnText}>Return to Game</Text>
        </Pressable>
      </Animated.View>
      <Pressable
        onPress={onForceEliminate}
        accessibilityRole="button"
        accessibilityLabel="Eliminate player"
        hitSlop={6}
        style={[styles.cornerBtn, styles.skullBtn]}
      >
        <Skull color={colors.text} size={20} />
      </Pressable>
    </Animated.View>
  );
}

const dieColors: Record<'rolling' | 'stopped' | 'winner' | 'tied', string> = {
  rolling: colors.text,
  stopped: colors.textMuted,
  winner: trackerColors.gold,
  tied: trackerColors.amber,
};

function FirstPlayerOverlay({ onPickFirst, mode }: SeatCardProps & { mode: Extract<SeatMode, { type: 'firstPlayer' }> }) {
  const die = mode.die;
  const status = die ? (die.isWinner ? 'winner' : die.isTied ? 'tied' : die.isStopped ? 'stopped' : 'rolling') : null;
  return (
    <Pressable
      onPress={onPickFirst}
      disabled={!mode.canPick}
      accessibilityRole="button"
      accessibilityLabel="Go first"
      style={styles.firstOverlay}
    >
      {status && die ? (
        <View style={[styles.die, { borderColor: dieColors[status] }, status === 'winner' && styles.dieWinner]}>
          <Text style={[styles.dieText, { color: dieColors[status] }]}>{die.currentValue}</Text>
        </View>
      ) : mode.canPick ? (
        <Text style={styles.firstText}>Tap to go first</Text>
      ) : null}
    </Pressable>
  );
}

function EliminationOverlay({
  player,
  state,
  killers,
  killDisplay,
  scoopPhrase,
  onRevive,
  onKiller,
  onScoop,
}: SeatCardProps) {
  if (!state.eliminationConfirmed) {
    return (
      <Animated.View entering={FadeIn.duration(200)} style={[styles.elimCard, styles.elimSelecting]}>
        <Text style={styles.elimTitle}>Eliminated</Text>
        <View style={styles.killers}>
          {killers.map((k) => (
            <Pressable
              key={k.position}
              onPress={() => k.playerId && onKiller(k.playerId)}
              accessibilityRole="button"
              style={({ pressed }) => [styles.killerBtn, pressed && styles.pressed]}
            >
              <View style={[styles.killerSwatch, { backgroundColor: getSeatColor(k.position).primary }]} />
              <Text style={styles.killerName} numberOfLines={1}>
                {k.playerName}
              </Text>
            </Pressable>
          ))}
          <Pressable
            onPress={onScoop}
            accessibilityRole="button"
            accessibilityLabel="Scooped"
            style={({ pressed }) => [styles.killerBtn, styles.scoopBtn, pressed && styles.pressed]}
          >
            <Flag color={colors.text} size={20} />
          </Pressable>
        </View>
        {!state.forceEliminated && (
          <Pressable
            onPress={onRevive}
            accessibilityRole="button"
            accessibilityLabel={`Revive ${player.playerName}`}
            hitSlop={6}
            style={[styles.cornerBtn, styles.reviveBtn]}
          >
            <Heart color={colors.text} size={20} />
          </Pressable>
        )}
      </Animated.View>
    );
  }

  if (state.eliminationType === 'scoop') {
    return (
      <Animated.View entering={FadeIn.duration(200)} style={[styles.elimCard, styles.elimScooped]}>
        <Flag color={trackerColors.grey} size={32} />
        <Text style={[styles.elimTitle, styles.scoopTitle]}>Scooped</Text>
        <Text style={styles.elimPrompt}>{scoopPhrase}</Text>
      </Animated.View>
    );
  }

  return (
    <Animated.View entering={FadeIn.duration(200)} style={[styles.elimCard, styles.elimConfirmed]}>
      <Text style={styles.elimTitle}>Eliminated</Text>
      {killDisplay ? <Text style={styles.elimPrompt}>{killDisplay}</Text> : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { flex: 1, borderRadius: 16, overflow: 'hidden' },
  trackingDim: { ...FILL, backgroundColor: 'rgba(0,0,0,0.7)' },
  header: { position: 'absolute', top: spacing.sm, left: 72, right: 72, alignItems: 'center', zIndex: 3 },
  name: { color: colors.text, fontSize: fontSizes.lg, fontWeight: '800', textShadowColor: 'rgba(0,0,0,0.3)', textShadowRadius: 4 },
  deck: { color: colors.text, fontSize: fontSizes.xs, opacity: 0.9 },
  borrowed: { color: trackerColors.amber, fontSize: 10, fontWeight: '600' },
  center: { ...FILL, alignItems: 'center', justifyContent: 'center' },
  total: {
    color: colors.text,
    fontSize: 88,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
    textShadowColor: 'rgba(0,0,0,0.4)',
    textShadowOffset: { width: 0, height: 4 },
    textShadowRadius: 8,
  },
  lethal: { color: trackerColors.red, textShadowColor: 'rgba(239,68,68,0.7)', textShadowRadius: 20 },
  side: { position: 'absolute', top: 0, bottom: 0, width: '35%', alignItems: 'center', justifyContent: 'center', zIndex: 1 },
  sideLeft: { left: 0 },
  sideRight: { right: 0 },
  sideActive: { backgroundColor: 'rgba(0,0,0,0.3)' },
  sideDisabled: { opacity: 0.15 },
  sideText: { color: 'rgba(255,255,255,0.8)', fontSize: 44, fontWeight: '700', fontVariant: ['tabular-nums'] },
  crown: {
    position: 'absolute',
    top: spacing.sm,
    left: spacing.sm,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(0,0,0,0.7)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 4,
  },
  commanderPanel: {
    ...FILL,
    backgroundColor: 'rgba(0,0,0,0.85)',
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 5,
  },
  commanderContent: { alignItems: 'center', gap: spacing.md },
  commanderTitleBox: { alignItems: 'center' },
  commanderTitle: { color: colors.text, fontSize: fontSizes.xl, fontWeight: '900', letterSpacing: 2, textTransform: 'uppercase' },
  returnBtn: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.4)',
  },
  returnText: { color: colors.text, fontSize: fontSizes.sm, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1 },
  cornerBtn: {
    position: 'absolute',
    top: spacing.sm,
    right: spacing.sm,
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
  },
  skullBtn: { backgroundColor: 'rgba(239,68,68,0.9)', borderColor: trackerColors.red },
  reviveBtn: { backgroundColor: 'rgba(16,185,129,0.9)', borderColor: colors.success },
  firstOverlay: {
    ...FILL,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 6,
  },
  firstText: { color: colors.text, fontSize: fontSizes.lg, fontWeight: '800' },
  die: {
    width: 96,
    height: 96,
    borderRadius: radii.lg,
    borderWidth: 4,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dieWinner: { backgroundColor: 'rgba(255,215,0,0.2)', transform: [{ scale: 1.1 }] },
  dieText: { fontSize: 48, fontWeight: '900', fontVariant: ['tabular-nums'] },
  elimCard: {
    ...FILL,
    borderRadius: 16,
    borderWidth: 4,
    padding: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    zIndex: 10,
  },
  elimSelecting: { backgroundColor: trackerColors.panel, borderColor: trackerColors.red },
  elimConfirmed: { backgroundColor: 'rgba(0,0,0,0.9)', borderColor: trackerColors.red },
  elimScooped: { backgroundColor: 'rgba(20,20,25,0.95)', borderColor: trackerColors.grey },
  elimTitle: { color: trackerColors.red, fontSize: fontSizes.xl, fontWeight: '900', letterSpacing: 2, textTransform: 'uppercase' },
  scoopTitle: { color: colors.textMuted },
  elimPrompt: { color: colors.textBody, fontSize: fontSizes.sm, textAlign: 'center' },
  killers: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.sm },
  killerBtn: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radii.md,
    backgroundColor: trackerColors.raised,
    borderWidth: 1,
    borderColor: trackerColors.raisedBorder,
    maxWidth: 180,
  },
  killerSwatch: { width: 14, height: 14, borderRadius: 3 },
  killerName: { color: colors.text, fontSize: fontSizes.sm, fontWeight: '700', flexShrink: 1 },
  scoopBtn: { paddingHorizontal: spacing.lg },
  pressed: { opacity: 0.8 },
});
