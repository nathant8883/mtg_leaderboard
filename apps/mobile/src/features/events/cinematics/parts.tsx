/**
 * Shared pieces of the event cinematics (ports of web's CinematicParts and
 * CinematicPhases, framer-motion there, Reanimated here). Everything runs on
 * the UI thread: entering/layout animations and shared-value loops only.
 */
import type { EventPlayerEntry, EventPodAssignment, EventResponse, EventStandingsEntry } from '@podpal/api-client';
import { eventPlayerPhoto } from '@podpal/core';
import { useEffect, type ReactNode } from 'react';
import { useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  FadeOut,
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  ZoomIn,
} from 'react-native-reanimated';

import { isDraft, tableLabel } from '@/features/events/eventLogic';
import { alpha, useRankColor } from '@/features/events/parts';
import { makeStyles, useTheme } from '@/theme';
import { Avatar, Icon, Text } from '@/ui';

/** One phase's wrapper: fades in and out as phases change */
export function Phase({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const styles = useStyles();
  return (
    <Animated.View entering={FadeIn.duration(300)} exiting={FadeOut.duration(200)} style={[styles.phase, style]}>
      {children}
    </Animated.View>
  );
}

/** Big title that lands from oversized and transparent, like web's blur-in */
export function SlamText({ children, accent = false, size = 40 }: { children: ReactNode; accent?: boolean; size?: number }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const scale = useSharedValue(2.2);
  const opacity = useSharedValue(0);
  useEffect(() => {
    scale.value = withSpring(1, { stiffness: 200, damping: 20 });
    opacity.value = withTiming(1, { duration: 350 });
  }, [scale, opacity]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value, transform: [{ scale: scale.value }] }));
  return (
    <Animated.Text
      style={[styles.slam, { color: accent ? colors.accent : colors.textPrimary, fontSize: size, lineHeight: Math.round(size * 1.15) }, style]}
      numberOfLines={2}
      adjustsFontSizeToFit
    >
      {children}
    </Animated.Text>
  );
}

/** Thin broadcast scan line sweeping down the screen */
export function ScanLine() {
  const styles = useStyles();
  const { height } = useWindowDimensions();
  const y = useSharedValue(0);
  useEffect(() => {
    y.value = withRepeat(withTiming(1, { duration: 2400, easing: Easing.linear }), -1);
  }, [y]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.value * height }] }));
  return <Animated.View pointerEvents="none" style={[styles.scan, style]} />;
}

/** Round progress: done rounds filled, the current one pulsing */
export function RoundDots({ total, current, completed }: { total: number; current: number; completed: number }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={styles.dots} accessible accessibilityLabel={`Round ${current} of ${total}`}>
      {Array.from({ length: total }, (_, i) => {
        const n = i + 1;
        if (n === current && n > completed) return <PulseDot key={n} />;
        return <View key={n} style={[styles.dot, { backgroundColor: n <= completed ? colors.signalGain : colors.lineStrong }]} />;
      })}
    </View>
  );
}

function PulseDot() {
  const styles = useStyles();
  const { colors } = useTheme();
  const pulse = useSharedValue(1);
  useEffect(() => {
    pulse.value = withRepeat(withSequence(withTiming(1.5, { duration: 600 }), withTiming(1, { duration: 600 })), -1);
  }, [pulse]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }] }));
  return <Animated.View style={[styles.dot, { backgroundColor: colors.accent }, style]} />;
}

export function CinematicPlayerTile({
  player,
  size = 56,
  seed,
  points,
}: {
  player: EventPlayerEntry;
  size?: number;
  seed?: number;
  points?: number;
}) {
  const styles = useStyles();
  return (
    <View style={styles.tile}>
      <View>
        <Avatar name={player.player_name} src={eventPlayerPhoto(player.avatar)} size={size} decorative />
        {seed !== undefined && seed > 0 && (
          <View style={styles.seed} accessible accessibilityLabel={`Seed ${seed}`}>
            <Text style={styles.seedText}>{seed}</Text>
          </View>
        )}
      </View>
      <Text variant="label" align="center" numberOfLines={1} style={{ maxWidth: size + 32 }}>
        {player.player_name}
      </Text>
      {points !== undefined && (
        <View style={styles.points}>
          <Text style={styles.pointsText}>{points} pts</Text>
        </View>
      )}
    </View>
  );
}

/** Players in a ring that slowly turns; avatars stay upright */
export function OrbitRing({ players, size = 220 }: { players: EventPlayerEntry[]; size?: number }) {
  const styles = useStyles();
  const turn = useSharedValue(0);
  useEffect(() => {
    turn.value = withRepeat(withTiming(360, { duration: 9000, easing: Easing.linear }), -1);
  }, [turn]);
  const ring = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value}deg` }] }));
  const upright = useAnimatedStyle(() => ({ transform: [{ rotate: `${-turn.value}deg` }] }));
  const avatar = 32;
  const radius = size / 2 - avatar / 2 - 4;

  return (
    <Animated.View style={[{ width: size, height: size }, ring]}>
      {players.map((p, i) => {
        const angle = (i / players.length) * 2 * Math.PI - Math.PI / 2;
        return (
          <Animated.View
            key={p.player_id}
            style={[
              styles.orbiter,
              { left: size / 2 + Math.cos(angle) * radius - avatar / 2, top: size / 2 + Math.sin(angle) * radius - avatar / 2 },
              upright,
            ]}
          >
            <Avatar name={p.player_name} src={eventPlayerPhoto(p.avatar)} size={avatar} decorative />
          </Animated.View>
        );
      })}
    </Animated.View>
  );
}

/** "Seeding Pods" / "Reseeding": the broadcast interstitial */
export function Interstitial({ text, players }: { text: string; players: EventPlayerEntry[] }) {
  const styles = useStyles();
  return (
    <Phase>
      <ScanLine />
      <Flicker>
        <Text style={styles.interstitial}>{text}</Text>
      </Flicker>
      <OrbitRing players={players} />
    </Phase>
  );
}

/** A faint glitch flicker on the interstitial title */
function Flicker({ children }: { children: ReactNode }) {
  const opacity = useSharedValue(1);
  useEffect(() => {
    opacity.value = withRepeat(
      withSequence(withDelay(1400, withTiming(0.55, { duration: 60 })), withTiming(1, { duration: 80 }), withTiming(0.8, { duration: 50 }), withTiming(1, { duration: 70 })),
      -1,
    );
  }, [opacity]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

/** A rounded label that drops in: "Round 2 Ready", "Ready!", the closing line */
export function Pill({ children, tone = 'gain' }: { children: ReactNode; tone?: 'gain' | 'accent' }) {
  const styles = useStyles();
  return (
    <Animated.View entering={FadeInDown.springify().stiffness(300).damping(25)} style={[styles.pill, tone === 'accent' ? styles.pillAccent : styles.pillGain]}>
      <Text variant="displayS" align="center" color={tone === 'accent' ? 'accent' : 'signalGain'} numberOfLines={2}>
        {children}
      </Text>
    </Animated.View>
  );
}

/** "Round N Ready" resting state */
export function Settled({ round, total, completed }: { round: number; total: number; completed: number }) {
  return (
    <Phase>
      <Pill>Round {round} Ready</Pill>
      <RoundDots total={total} current={round} completed={completed} />
    </Phase>
  );
}

/** Tables revealed one after another, players in their seats */
export function PodsReveal({
  event,
  pods,
  seeds,
  points,
  title,
}: {
  event: EventResponse;
  pods: EventPodAssignment[];
  seeds?: Record<string, number>;
  points?: Record<string, number>;
  title?: ReactNode;
}) {
  const styles = useStyles();
  const findPlayer = (id: string) => event.players.find((p) => p.player_id === id);
  const draft = isDraft(event);
  const tile = pods.length > 3 ? 36 : 44;
  return (
    <Phase style={styles.podsPhase}>
      {title}
      <View style={styles.pods}>
        {pods.map((pod, i) => (
          <Animated.View
            key={pod.pod_index}
            entering={ZoomIn.delay(i * 150).springify().stiffness(200).damping(20)}
            style={[styles.pod, draft && styles.podHalf]}
          >
            <GlowBorder delay={i * 200} />
            <Text variant="label" color="accent">
              {tableLabel(event, pod.pod_index)}
            </Text>
            <View style={styles.podPlayers}>
              {pod.player_ids.map((id, j) => {
                const player = findPlayer(id);
                if (!player) return null;
                return (
                  <View key={id} style={styles.podSeat}>
                    {draft && j === 1 && (
                      <Text variant="displayS" color="textTertiary">
                        vs
                      </Text>
                    )}
                    <Animated.View entering={FadeInDown.delay(i * 150 + 200 + j * 80)}>
                      <CinematicPlayerTile player={player} size={tile} seed={seeds?.[id]} points={points?.[id]} />
                    </Animated.View>
                  </View>
                );
              })}
            </View>
          </Animated.View>
        ))}
      </View>
    </Phase>
  );
}

/** The arriving pod's border glow (web's pod-glow-arrive) */
function GlowBorder({ delay }: { delay: number }) {
  const styles = useStyles();
  const glow = useSharedValue(0);
  useEffect(() => {
    glow.value = withDelay(delay, withSequence(withTiming(1, { duration: 400 }), withTiming(0.35, { duration: 900 })));
  }, [glow, delay]);
  const style = useAnimatedStyle(() => ({ opacity: glow.value }));
  return <Animated.View pointerEvents="none" style={[styles.glow, style]} />;
}

/** One standings row; reorders with a spring when the list re-sorts */
export function RankRow({
  player,
  rank,
  points,
  delta,
  topMover,
}: {
  player: EventPlayerEntry;
  rank: number;
  points: number;
  delta?: number;
  topMover?: boolean;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const rankColor = useRankColor();
  return (
    <Animated.View layout={LinearTransition.springify().stiffness(200).damping(25)} style={[styles.rankRow, topMover && styles.topMover]}>
      <Text style={[styles.rank, { color: rankColor(rank) }]}>{rank}</Text>
      <Avatar name={player.player_name} src={eventPlayerPhoto(player.avatar)} size={32} decorative />
      <Text variant="title" numberOfLines={1} style={styles.rankName}>
        {player.player_name}
      </Text>
      {delta !== undefined && delta !== 0 && (
        <Animated.View
          entering={ZoomIn.delay(700)}
          style={styles.delta}
          accessible
          accessibilityLabel={delta > 0 ? `up ${delta}` : `down ${Math.abs(delta)}`}
        >
          <View style={delta > 0 && styles.flip}>
            <Icon name="chevron" size={14} color={delta > 0 ? colors.signalGain : colors.signalLoss} />
          </View>
          <Text variant="statS" color={delta > 0 ? 'signalGain' : 'signalLoss'}>
            {Math.abs(delta)}
          </Text>
        </Animated.View>
      )}
      <Text variant="statS" color="accent">
        {points} pts
      </Text>
    </Animated.View>
  );
}

export function StandingsShift({
  title,
  accent = false,
  event,
  rows,
  deltas,
  topMoverId,
}: {
  title: string;
  accent?: boolean;
  event: EventResponse;
  rows: EventStandingsEntry[];
  deltas?: Record<string, number>;
  topMoverId?: string | null;
}) {
  const styles = useStyles();
  return (
    <Phase style={styles.standingsPhase}>
      <Text variant="displayM" align="center" color={accent ? 'accent' : 'textPrimary'}>
        {title}
      </Text>
      <View style={styles.rankList}>
        {rows.map((entry, i) => {
          const player = event.players.find((p) => p.player_id === entry.player_id);
          if (!player) return null;
          return (
            <RankRow
              key={entry.player_id}
              player={player}
              rank={i + 1}
              points={entry.total_points}
              delta={deltas?.[entry.player_id]}
              topMover={!!deltas && entry.player_id === topMoverId}
            />
          );
        })}
      </View>
    </Phase>
  );
}

/** Check / crown badge that pops in over a heading */
export function Badge({ children, tone = 'gain' }: { children: ReactNode; tone?: 'gain' | 'accent' }) {
  const styles = useStyles();
  return (
    <Animated.View
      entering={ZoomIn.delay(200).springify().stiffness(300).damping(15)}
      style={[styles.badge, tone === 'accent' ? styles.pillAccent : styles.pillGain]}
    >
      {children}
    </Animated.View>
  );
}

const useStyles = makeStyles(({ colors, radius, space, type }) => ({
  phase: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center', gap: space[6], padding: space[4] },
  slam: { fontFamily: type.displayXl.fontFamily, textAlign: 'center' },
  scan: { position: 'absolute', left: 0, right: 0, top: 0, height: 2, backgroundColor: colors.accentSoft },
  dots: { flexDirection: 'row', gap: space[2], alignItems: 'center' },
  dot: { width: 10, height: 10, borderRadius: radius.full },
  tile: { alignItems: 'center', gap: space[1] },
  seed: {
    position: 'absolute',
    top: -4,
    right: -4,
    width: 20,
    height: 20,
    borderRadius: radius.full,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  seedText: { fontFamily: type.statS.fontFamily, fontSize: 12, lineHeight: 14, color: colors.textInverse },
  points: { paddingHorizontal: 6, paddingVertical: 1, borderRadius: radius.xs, backgroundColor: colors.accentSoft },
  pointsText: { fontFamily: type.statS.fontFamily, fontSize: 12, lineHeight: 14, color: colors.accent },
  orbiter: { position: 'absolute' },
  interstitial: { fontFamily: type.displayXl.fontFamily, fontSize: 34, lineHeight: 40, color: colors.accent, textAlign: 'center' },
  pill: { paddingHorizontal: space[6], paddingVertical: space[3], borderRadius: radius.md, borderWidth: 1 },
  pillGain: { borderColor: alpha(colors.signalGain, 0.4), backgroundColor: alpha(colors.signalGain, 0.1) },
  pillAccent: { borderColor: alpha(colors.accent, 0.4), backgroundColor: colors.accentSoft },
  podsPhase: { justifyContent: 'center' },
  pods: { width: '100%', flexDirection: 'row', flexWrap: 'wrap', gap: space[3], justifyContent: 'center' },
  pod: {
    width: '100%',
    gap: space[2],
    padding: space[3],
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    backgroundColor: colors.bgSurface,
  },
  podHalf: { width: '47%' },
  glow: {
    position: 'absolute', top: 0, right: 0, bottom: 0, left: 0,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: colors.accent,
    boxShadow: `0 0 16px ${alpha(colors.accent, 0.6)}`,
  },
  podPlayers: { flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center', flexWrap: 'wrap', rowGap: space[2] },
  podSeat: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  standingsPhase: { justifyContent: 'center', gap: space[4] },
  rankList: { width: '100%', gap: space[2] },
  rankRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingHorizontal: space[3],
    paddingVertical: space[2],
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.lineSubtle,
    backgroundColor: colors.bgSurface,
  },
  topMover: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  rank: { width: 28, textAlign: 'center', fontFamily: type.displayM.fontFamily, fontSize: 20, lineHeight: 24 },
  rankName: { flex: 1 },
  delta: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  flip: { transform: [{ rotate: '180deg' }] },
  badge: { width: 80, height: 80, borderRadius: radius.full, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
}));
