/**
 * Shared pieces of the event cinematics (ports of web's CinematicParts and
 * CinematicPhases, framer-motion there, Reanimated here). Everything runs on
 * the UI thread: entering/layout animations and shared-value loops only.
 */
import type { EventPlayerEntry, EventPodAssignment, EventResponse, EventStandingsEntry } from '@podpal/api-client';
import { legacyColors as colors, legacyFontSizes as fontSizes, legacyGradients as gradients, legacyRadii as radii, legacySpacing as spacing } from '@podpal/tokens';
import { useEffect, type ReactNode } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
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

import { PlayerAvatar } from '@/components/display/PlayerAvatar';
import { isDraft, tableLabel } from '@/features/events/eventLogic';
import { alpha, rankColor } from '@/features/events/parts';
import { FILL } from '@/features/tracker/components/primitives';

export const cinemaColors = {
  backdrop: colors.background,
  accent: colors.primary,
  accentDeep: gradients.primary[1],
  gold: gradients.gold[0],
  goldDeep: gradients.gold[1],
  ready: colors.success,
} as const;

/** One phase's wrapper: fades in and out as phases change */
export function Phase({ children, style }: { children: ReactNode; style?: object }) {
  return (
    <Animated.View entering={FadeIn.duration(300)} exiting={FadeOut.duration(200)} style={[styles.phase, style]}>
      {children}
    </Animated.View>
  );
}

/** Big title that lands from oversized and transparent, like web's blur-in */
export function SlamText({ children, color = colors.text, size = 40 }: { children: ReactNode; color?: string; size?: number }) {
  const scale = useSharedValue(2.2);
  const opacity = useSharedValue(0);
  useEffect(() => {
    scale.value = withSpring(1, { stiffness: 200, damping: 20 });
    opacity.value = withTiming(1, { duration: 350 });
  }, [scale, opacity]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value, transform: [{ scale: scale.value }] }));
  return (
    <Animated.Text style={[styles.slam, { color, fontSize: size }, style]} numberOfLines={2} adjustsFontSizeToFit>
      {children}
    </Animated.Text>
  );
}

/** Thin broadcast scan line sweeping down the screen */
export function ScanLine() {
  const { height } = useWindowDimensions();
  const y = useSharedValue(0);
  useEffect(() => {
    y.value = withRepeat(withTiming(1, { duration: 2400, easing: Easing.linear }), -1);
  }, [y]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.value * height }] }));
  return <Animated.View pointerEvents="none" style={[styles.scan, style]} />;
}

/** Round progress: done rounds green, the current one pulsing */
export function RoundDots({ total, current, completed }: { total: number; current: number; completed: number }) {
  return (
    <View style={styles.dots}>
      {Array.from({ length: total }, (_, i) => {
        const n = i + 1;
        if (n === current && n > completed) return <PulseDot key={n} />;
        return <View key={n} style={[styles.dot, { backgroundColor: n <= completed ? cinemaColors.ready : colors.border }]} />;
      })}
    </View>
  );
}

function PulseDot() {
  const pulse = useSharedValue(1);
  useEffect(() => {
    pulse.value = withRepeat(withSequence(withTiming(1.5, { duration: 600 }), withTiming(1, { duration: 600 })), -1);
  }, [pulse]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }] }));
  return <Animated.View style={[styles.dot, { backgroundColor: cinemaColors.accent }, style]} />;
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
  return (
    <View style={styles.tile}>
      <View>
        <PlayerAvatar name={player.player_name} customAvatar={player.avatar} size={size} />
        {seed !== undefined && seed > 0 && (
          <View style={styles.seed}>
            <Text style={styles.seedText}>{seed}</Text>
          </View>
        )}
      </View>
      <Text style={[styles.tileName, { maxWidth: size + 32 }]} numberOfLines={1}>
        {player.player_name}
      </Text>
      {points !== undefined && <Text style={styles.points}>{points} pts</Text>}
    </View>
  );
}

/** Players in a ring that slowly turns; avatars stay upright */
export function OrbitRing({ players, size = 220 }: { players: EventPlayerEntry[]; size?: number }) {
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
            <PlayerAvatar name={p.player_name} customAvatar={p.avatar} size={avatar} />
          </Animated.View>
        );
      })}
    </Animated.View>
  );
}

/** "Seeding Pods" / "Reseeding": the broadcast interstitial */
export function Interstitial({ text, players }: { text: string; players: EventPlayerEntry[] }) {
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

/** "Round N Ready" resting state */
export function Settled({ round, total, completed }: { round: number; total: number; completed: number }) {
  return (
    <Phase>
      <Animated.View entering={FadeInDown.springify().stiffness(300).damping(25)} style={[styles.pill, styles.readyPill]}>
        <Text style={[styles.pillText, { color: cinemaColors.ready }]}>Round {round} Ready</Text>
      </Animated.View>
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
            <Text style={styles.podLabel}>{tableLabel(event, pod.pod_index)}</Text>
            <View style={styles.podPlayers}>
              {pod.player_ids.map((id, j) => {
                const player = findPlayer(id);
                if (!player) return null;
                return (
                  <View key={id} style={styles.podSeat}>
                    {draft && j === 1 && <Text style={styles.vs}>VS</Text>}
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
  return (
    <Animated.View layout={LinearTransition.springify().stiffness(200).damping(25)} style={[styles.rankRow, topMover && styles.topMover]}>
      <Text style={[styles.rank, { color: rankColor(rank) }]}>{rank}</Text>
      <PlayerAvatar name={player.player_name} customAvatar={player.avatar} size={32} />
      <Text style={styles.rankName} numberOfLines={1}>
        {player.player_name}
      </Text>
      {delta !== undefined && delta !== 0 && (
        <Animated.Text entering={ZoomIn.delay(700)} style={[styles.delta, { color: delta > 0 ? colors.success : colors.danger }]}>
          {delta > 0 ? `▲${delta}` : `▼${Math.abs(delta)}`}
        </Animated.Text>
      )}
      <Text style={styles.rankPoints}>{points} pts</Text>
    </Animated.View>
  );
}

export function StandingsShift({
  title,
  color,
  event,
  rows,
  deltas,
  topMoverId,
}: {
  title: string;
  color: string;
  event: EventResponse;
  rows: EventStandingsEntry[];
  deltas?: Record<string, number>;
  topMoverId?: string | null;
}) {
  return (
    <Phase style={styles.standingsPhase}>
      <Text style={[styles.heading, { color }]}>{title}</Text>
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

/** Check / trophy badge that pops in over a heading */
export function Badge({ children, color }: { children: ReactNode; color: string }) {
  return (
    <Animated.View
      entering={ZoomIn.delay(200).springify().stiffness(300).damping(15)}
      style={[styles.badge, { borderColor: alpha(color, 0.4), backgroundColor: alpha(color, 0.15) }]}
    >
      {children}
    </Animated.View>
  );
}

export const cinemaStyles = StyleSheet.create({
  heading: { color: colors.text, fontSize: fontSizes.xxl, fontWeight: '800', textAlign: 'center' },
  sub: { color: colors.textMuted, fontSize: fontSizes.lg, textAlign: 'center' },
  pill: { paddingHorizontal: spacing.xl, paddingVertical: spacing.md, borderRadius: radii.pill, borderWidth: 1 },
  pillText: { fontSize: fontSizes.lg, fontWeight: '800', textAlign: 'center' },
});

const styles = StyleSheet.create({
  phase: { ...FILL, alignItems: 'center', justifyContent: 'center', gap: spacing.xl, padding: spacing.lg },
  slam: { fontWeight: '900', textAlign: 'center', letterSpacing: 1 },
  scan: { position: 'absolute', left: 0, right: 0, top: 0, height: 2, backgroundColor: alpha(colors.primary, 0.25) },
  dots: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5 },
  tile: { alignItems: 'center', gap: 4 },
  seed: {
    position: 'absolute',
    top: -4,
    right: -4,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  seedText: { color: colors.text, fontSize: 10, fontWeight: '800' },
  tileName: { color: colors.text, fontSize: fontSizes.xs, fontWeight: '600', textAlign: 'center' },
  points: {
    color: colors.primary,
    fontSize: 10,
    fontWeight: '800',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: radii.pill,
    backgroundColor: alpha(colors.primary, 0.15),
    overflow: 'hidden',
  },
  orbiter: { position: 'absolute' },
  interstitial: {
    color: colors.primary,
    fontSize: 34,
    fontWeight: '900',
    textTransform: 'uppercase',
    letterSpacing: 4,
    textAlign: 'center',
    textShadowColor: alpha(gradients.primary[1], 0.8),
    textShadowRadius: 16,
  },
  pill: cinemaStyles.pill,
  readyPill: { borderColor: alpha(colors.success, 0.4), backgroundColor: alpha(colors.success, 0.1) },
  pillText: cinemaStyles.pillText,
  podsPhase: { justifyContent: 'center' },
  pods: { width: '100%', flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, justifyContent: 'center' },
  pod: {
    width: '100%',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: alpha(colors.primary, 0.4),
    backgroundColor: colors.surface,
  },
  podHalf: { width: '47%' },
  glow: {
    ...FILL,
    borderRadius: radii.lg,
    borderWidth: 2,
    borderColor: colors.primary,
    boxShadow: `0 0 16px ${alpha(colors.primary, 0.6)}`,
  },
  podLabel: { color: colors.primary, fontSize: fontSizes.xs, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 2 },
  podPlayers: { flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center', flexWrap: 'wrap', rowGap: spacing.sm },
  podSeat: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  vs: { color: colors.textFaint, fontSize: fontSizes.md, fontWeight: '900' },
  standingsPhase: { justifyContent: 'center', gap: spacing.lg },
  heading: cinemaStyles.heading,
  rankList: { width: '100%', gap: spacing.sm },
  rankRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  topMover: { borderColor: alpha(colors.primary, 0.5), backgroundColor: alpha(colors.primary, 0.12) },
  rank: { width: 28, textAlign: 'center', fontSize: fontSizes.xl, fontWeight: '900', fontVariant: ['tabular-nums'] },
  rankName: { flex: 1, color: colors.text, fontSize: fontSizes.md, fontWeight: '600' },
  delta: { fontSize: fontSizes.sm, fontWeight: '800' },
  rankPoints: { color: colors.primary, fontSize: fontSizes.sm, fontWeight: '800', fontVariant: ['tabular-nums'] },
  badge: { width: 80, height: 80, borderRadius: 40, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
