/**
 * One player's seat during the game, laid out in the player's own frame: the
 * table (TableGrid) turns the whole card to face them, as one piece, and
 * everything inside follows.
 *
 * Modes: first-player pick (tap / dice), life, and commander damage, where the
 * tracking player's seat shows the panel and every opponent's seat counts the
 * damage their commander has dealt.
 *
 * Facing across the card is drawn exactly as it always has been. Facing
 * outward or one way (`seat.fitted`) it measures itself and fits what it draws
 * to its own size and around the centre button (seatFit in layout.ts).
 */
import { dieMoment, dieSizeFor, getSeatColor, type DieId, type DieState, type PlayerGameState, type PlayerSlot } from '@podpal/core';
import { Crown, Flag, Heart, Skull } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View, type LayoutChangeEvent, type TextStyle, type ViewStyle } from 'react-native';
import { GestureDetector, useCompetingGestures, usePanGesture } from 'react-native-gesture-handler';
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

import { FILL, trackerColors } from '@/features/tracker/components/primitives';
import { DieView } from '@/features/dice/DieView';
import { SeatBackground } from '@/features/tracker/components/SeatBackground';
import { HoldButton } from '@/features/tracker/game/HoldButton';
import { useSeatHold } from '@/features/tracker/game/useSeatHold';
import {
  ACROSS_NAME_ASIDE,
  acrossAnswersPanel,
  acrossTitleRoom,
  answersFit,
  isSeatSwipe,
  seatFit,
  swipeOffsets,
  titleLineHeight,
  titleSize,
  type SeatFit,
  type TableSeat,
} from '@/features/tracker/layout';
import { colors, fontSizes, radii, spacing } from '@/features/tracker/liveGameTheme';

export type SeatMode =
  | { type: 'firstPlayer'; die?: DieState; /** The die this seat rolls */ dice: DieId; canPick: boolean }
  | { type: 'life'; delta?: number }
  | { type: 'commanderTracking'; shakeKey: number }
  | { type: 'commanderOpponent'; damage: number; lethal: boolean; delta?: number };

export interface SeatCardProps {
  player: PlayerSlot;
  state: PlayerGameState;
  /** Where the seat is at the table: how far it is turned and where the centre button meets it */
  seat: TableSeat;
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
  /** Held still on the name or background: open the seat's menu. Undefined while it can't open */
  onHoldMenu?: () => void;
}

type PanConfig = Parameters<typeof usePanGesture>[0];

/**
 * What every part of the card is given: the seat's props and, for a fitted seat, its fit.
 * `answersIn` is the fit the who-took-them-out card is drawn to: the seat's own, or the
 * panel's for a seat facing across at a table of five or six, where nothing else is fitted.
 */
type PartProps = SeatCardProps & {
  fit: SeatFit | null;
  answersIn: SeatFit | null;
  /** A − or + pressed or let go, so a hold on it isn't also the seat's hold */
  onButtonPress: (pressed: boolean) => void;
};

export function SeatCard(props: SeatCardProps) {
  const { player, state, seat, mode, isFirstPlayer, onEnterCommander } = props;
  const canSwipe = mode.type === 'life' && !state.eliminated;
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);

  // The swipe is the player's own left and right, whichever way that runs across the screen.
  // Its config is one object while the seat can be swiped: a new one on every draw would be
  // sent to the gesture again each time a life total changes, and for a moment the gesture
  // would be without its offsets (see HoldButton).
  const rotation = seat.rotation;
  const enterCommander = useRef(onEnterCommander);
  useEffect(() => {
    enterCommander.current = onEnterCommander;
  }, [onEnterCommander]);
  const swipeConfig = useMemo<PanConfig>(() => {
    // (Written out one by one: the worklets plugin does not take a spread in a gesture's config.)
    const offsets = swipeOffsets(rotation);
    return {
      enabled: canSwipe,
      disableReanimated: true,
      runOnJS: true,
      activeOffsetX: offsets.activeOffsetX,
      activeOffsetY: offsets.activeOffsetY,
      failOffsetX: offsets.failOffsetX,
      failOffsetY: offsets.failOffsetY,
      onDeactivate: (event) => {
        if (event.canceled) return;
        if (isSeatSwipe(event, rotation)) enterCommander.current();
      },
    };
  }, [canSwipe, rotation]);
  const swipe = usePanGesture(swipeConfig);
  const hold = useSeatHold(props.onHoldMenu);
  const gesture = useCompetingGestures(swipe, hold.gesture);

  const measure = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setSize((prev) => (prev && prev.width === width && prev.height === height ? prev : { width, height }));
  };
  const fit = seat.fitted && size ? seatFit(size.width, size.height, seat.hub) : null;
  const answersIn = seat.fitsAnswers && size ? acrossAnswersPanel(size.width, size.height, seat.hub) : fit;
  // A fitted seat draws nothing but its colour until it knows its size
  const drawn = !seat.fitted || fit !== null;
  const parts: PartProps = { ...props, fit, answersIn, onButtonPress: hold.onButtonPress };

  return (
    <GestureDetector gesture={gesture}>
      <View style={styles.card} accessibilityLabel={player.playerName} onLayout={seat.fitted || seat.fitsAnswers ? measure : undefined}>
        <SeatBackground position={player.position} />
        {mode.type === 'commanderTracking' && <View style={styles.trackingDim} />}

        {drawn && (
          <>
            <Header {...parts} />

            {mode.type === 'life' && <LifeCounter {...parts} delta={mode.delta} />}
            {mode.type === 'commanderOpponent' && <CommanderCounter {...parts} mode={mode} />}
            {mode.type === 'commanderTracking' && <CommanderPanel {...parts} shakeKey={mode.shakeKey} />}
            {mode.type === 'firstPlayer' && <FirstPlayerOverlay {...parts} mode={mode} />}

            {isFirstPlayer && mode.type !== 'firstPlayer' && (
              <View style={(fit?.marker ?? seat.marker) === 'right' ? styles.crownRight : styles.crown} accessibilityLabel="First player">
                <Crown color={trackerColors.gold} size={16} />
              </View>
            )}

            {state.eliminated && mode.type !== 'commanderTracking' && <EliminationOverlay {...parts} />}
          </>
        )}
      </View>
    </GestureDetector>
  );
}

/** "Eliminated" and the commander damage title at a fitted seat's scale */
function fittedTitle(fit: SeatFit): TextStyle {
  return { fontSize: titleSize(fit.title), lineHeight: titleLineHeight(fit.title), letterSpacing: 2 * fit.title };
}

/** A round corner button of a fitted seat: its size and the corner it sits in */
function fittedCorner(size: number, corner: Pick<ViewStyle, 'top' | 'bottom' | 'left' | 'right'>): ViewStyle {
  return { ...corner, width: size, height: size, borderRadius: size / 2 };
}

function Header({ player, state, seat, mode, onEnterCommander, fit }: PartProps) {
  const tappable = mode.type === 'life' && !state.eliminated;
  return (
    <View
      style={[
        styles.header,
        fit ? { left: fit.name.left, right: fit.name.right, alignItems: fit.name.align } : seat.nameAside && ACROSS_NAME_ASIDE,
      ]}
      pointerEvents="box-none"
    >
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
  fit,
  onButtonPress,
}: {
  disabled: boolean;
  delta?: number;
  onStep: (sign: 1 | -1, isHold: boolean) => void;
  holdDelay?: number;
  repeatInterval?: number;
  label: string;
  fit: SeatFit | null;
  onButtonPress: (pressed: boolean) => void;
}) {
  const sideText = [styles.sideText, fit && { fontSize: fit.side }];
  return (
    <>
      <HoldButton
        accessibilityLabel={`${label} down`}
        disabled={disabled}
        holdDelay={holdDelay}
        repeatInterval={repeatInterval}
        onStep={(isHold) => onStep(-1, isHold)}
        onPressChange={onButtonPress}
        style={[styles.side, styles.sideLeft, disabled && styles.sideDisabled]}
        activeStyle={styles.sideActive}
      >
        <Text style={sideText}>{delta !== undefined && delta < 0 ? delta : '−'}</Text>
      </HoldButton>
      <HoldButton
        accessibilityLabel={`${label} up`}
        disabled={disabled}
        holdDelay={holdDelay}
        repeatInterval={repeatInterval}
        onStep={(isHold) => onStep(1, isHold)}
        onPressChange={onButtonPress}
        style={[styles.side, styles.sideRight, disabled && styles.sideDisabled]}
        activeStyle={styles.sideActive}
      >
        <Text style={sideText}>{delta !== undefined && delta > 0 ? `+${delta}` : '+'}</Text>
      </HoldButton>
    </>
  );
}

function LifeCounter({ state, onLife, delta, fit, onButtonPress }: PartProps & { delta?: number }) {
  const pop = usePop(state.life);
  return (
    <>
      <View style={styles.center} pointerEvents="none">
        <Animated.Text style={[styles.total, fit && { fontSize: fit.total }, pop]} accessibilityLabel={`Life ${state.life}`}>
          {state.life}
        </Animated.Text>
      </View>
      <SideButtons
        label="Life"
        fit={fit}
        onButtonPress={onButtonPress}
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
  fit,
  onButtonPress,
}: PartProps & { mode: Extract<SeatMode, { type: 'commanderOpponent' }> }) {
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
            style={[styles.total, fit && { fontSize: fit.total }, mode.lethal && styles.lethal, pop]}
            accessibilityLabel={`Commander damage ${mode.damage}`}
          >
            {mode.damage}
          </Animated.Text>
        </Animated.View>
      </View>
      <SideButtons
        label="Commander damage"
        fit={fit}
        onButtonPress={onButtonPress}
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

function CommanderPanel({ onExitCommander, onForceEliminate, shakeKey, fit }: PartProps & { shakeKey: number }) {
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
  const title = [styles.commanderTitle, fit && fittedTitle(fit)];

  return (
    <Animated.View
      entering={swipeIn}
      style={[
        styles.commanderPanel,
        fit && { paddingTop: fit.hubTop, paddingBottom: Math.max(fit.hubBottom, fit.eliminate.lift) },
      ]}
    >
      <Animated.View style={[styles.commanderContent, shakeStyle]}>
        <Pressable onPress={onExitCommander} accessibilityRole="button" style={styles.commanderTitleBox}>
          <Text style={title}>Commander</Text>
          <Text style={title}>Damage</Text>
        </Pressable>
        <Pressable
          onPress={onExitCommander}
          accessibilityRole="button"
          style={[styles.returnBtn, fit && { paddingHorizontal: fit.returnInset }]}
        >
          <Text style={styles.returnText}>Return to game</Text>
        </Pressable>
      </Animated.View>
      <Pressable
        onPress={onForceEliminate}
        accessibilityRole="button"
        accessibilityLabel="Eliminate player"
        hitSlop={6}
        style={
          fit
            ? [
                styles.cornerFree,
                styles.skullBtn,
                fittedCorner(fit.eliminate.size, {
                  [fit.eliminate.edge === 'near' ? 'bottom' : 'top']: spacing.sm,
                  right: spacing.sm,
                }),
              ]
            : [styles.cornerBtn, styles.skullBtn]
        }
      >
        <Skull color={colors.text} size={20} />
      </Pressable>
    </Animated.View>
  );
}

/** The seat's die while it rolls, lands and wins: drawn over the whole seat, in the seat's own frame */
function RollingDie({ position, dice, die }: { position: number; dice: DieId; die: DieState }) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const measure = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setSize((prev) => (prev.width === width && prev.height === height ? prev : { width, height }));
  };
  const { width, height } = size;
  const frame = (now: number) => {
    const moment = dieMoment(die, now);
    return moment ? { die: dice, w: width, h: height, radius: 16, size: dieSizeFor(width, height), seat: position, ...moment } : null;
  };
  return (
    <View style={styles.rollingDie} onLayout={measure} pointerEvents="none">
      <DieView width={width} height={height} frame={frame} playing />
    </View>
  );
}

function FirstPlayerOverlay({ player, onPickFirst, mode }: PartProps & { mode: Extract<SeatMode, { type: 'firstPlayer' }> }) {
  const die = mode.die;
  return (
    <Pressable
      onPress={onPickFirst}
      disabled={!mode.canPick}
      accessibilityRole="button"
      accessibilityLabel="Go first"
      style={[styles.firstOverlay, die && styles.firstRolling]}
    >
      {die ? (
        <RollingDie position={player.position} dice={mode.dice} die={die} />
      ) : mode.canPick ? (
        <Text style={styles.firstText}>Tap to go first</Text>
      ) : null}
    </Pressable>
  );
}

function EliminationOverlay({
  player,
  state,
  seat,
  killers,
  killDisplay,
  scoopPhrase,
  onRevive,
  onKiller,
  onScoop,
  fit,
  answersIn,
}: PartProps) {
  const title = [styles.elimTitle, fit && fittedTitle(fit)];
  // Whatever fills a fitted panel starts clear of a centre button on the middle of an edge
  const clearOfHub = fit && { paddingTop: spacing.md + fit.hubTop, paddingBottom: spacing.md + fit.hubBottom };

  if (!state.eliminationConfirmed) {
    // The question is fitted in more seats than the rest: see PartProps
    const panel = answersIn;
    // Every player who could have, and "scooped"
    const answers = panel ? answersFit(panel, killers.length + 1, seat.fitsAnswers ? acrossTitleRoom(panel) : 0) : null;
    const answer = answers && { minHeight: answers.height, maxWidth: answers.maxWidth };
    return (
      <Animated.View
        entering={FadeIn.duration(200)}
        style={[
          styles.elimCard,
          styles.elimSelecting,
          panel &&
            answers && {
              padding: answers.padding,
              paddingTop: answers.padding + panel.hubTop,
              paddingBottom: answers.padding + panel.hubBottom,
              gap: answers.gap,
            },
        ]}
      >
        <View style={[styles.elimTitleBox, answers && { minHeight: answers.title }]}>
          <Text style={[styles.elimTitle, panel && fittedTitle(panel)]}>Eliminated</Text>
        </View>
        <View style={[styles.killers, answers && { gap: answers.gap }]}>
          {killers.map((k) => (
            <Pressable
              key={k.position}
              onPress={() => k.playerId && onKiller(k.playerId)}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.killerBtn,
                answer,
                answers && { paddingHorizontal: answers.inset },
                pressed && styles.pressed,
              ]}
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
            style={({ pressed }) => [styles.killerBtn, styles.scoopBtn, answer, pressed && styles.pressed]}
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
            style={
              panel
                ? [
                    styles.cornerFree,
                    styles.reviveBtn,
                    fittedCorner(panel.revive.size, { top: spacing.sm, [panel.revive.side]: spacing.sm }),
                  ]
                : [styles.cornerBtn, styles.reviveBtn]
            }
          >
            <Heart color={colors.text} size={20} />
          </Pressable>
        )}
      </Animated.View>
    );
  }

  if (state.eliminationType === 'scoop') {
    return (
      <Animated.View entering={FadeIn.duration(200)} style={[styles.elimCard, styles.elimScooped, clearOfHub]}>
        <Flag color={trackerColors.grey} size={32} />
        <Text style={[title, styles.scoopTitle]}>Scooped</Text>
        <Text style={styles.elimPrompt}>{scoopPhrase}</Text>
      </Animated.View>
    );
  }

  return (
    <Animated.View entering={FadeIn.duration(200)} style={[styles.elimCard, styles.elimConfirmed, clearOfHub]}>
      <Text style={title}>Eliminated</Text>
      {killDisplay ? <Text style={styles.elimPrompt}>{killDisplay}</Text> : null}
    </Animated.View>
  );
}

/** The first-player marker and the round corner buttons, less the corner they sit in */
const crownBase = {
  position: 'absolute',
  width: 28,
  height: 28,
  borderRadius: 14,
  backgroundColor: 'rgba(0,0,0,0.7)',
  alignItems: 'center',
  justifyContent: 'center',
  zIndex: 4,
} as const;
const cornerBase = { position: 'absolute', alignItems: 'center', justifyContent: 'center', borderWidth: 2 } as const;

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
  crown: { ...crownBase, top: spacing.sm, left: spacing.sm },
  crownRight: { ...crownBase, top: spacing.sm, right: spacing.sm },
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
  cornerBtn: { ...cornerBase, top: spacing.sm, right: spacing.sm, width: 44, height: 44, borderRadius: 22 },
  cornerFree: cornerBase,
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
  // Once the dice roll the seat shows bright, as Milo drew it
  firstRolling: { backgroundColor: 'transparent' },
  rollingDie: { ...FILL },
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
  elimTitleBox: { justifyContent: 'center' },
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
