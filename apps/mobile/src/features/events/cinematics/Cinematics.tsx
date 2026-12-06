/**
 * The four event cinematics, ported from web (framer-motion) to Reanimated:
 *
 * - Shuffle: the organizer's quick pod draw right after Start (web's ShuffleAnimation)
 * - Opening: event intro, roll call, seeding, round 1 pods (CinematicOpening)
 * - Reseed: round complete, rank shift, reseeding, new pods (CinematicReseed)
 * - Closing: final standings, champion, podium (CinematicClosing)
 *
 * Timings are about half of web's TV pacing (a phone in hand, not a screen
 * across the room), and shared-element "fly to pod" moves are replaced by
 * staggered entrances, which stay smooth on low-end Android.
 */
import type { EventResponse, EventStandingsEntry } from '@podpal/api-client';
import { legacyColors as colors, legacySpacing as spacing } from '@podpal/tokens';
import { Check, Crown, Trophy } from 'lucide-react-native';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  FadeInDown,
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
import type { CinematicKind } from '@/features/events/cinematicLogic';
import { CinematicStage, type Schedule } from '@/features/events/cinematics/CinematicStage';
import {
  Badge,
  CinematicPlayerTile,
  cinemaColors,
  cinemaStyles,
  Interstitial,
  Phase,
  PodsReveal,
  RoundDots,
  Settled,
  SlamText,
  StandingsShift,
} from '@/features/events/cinematics/parts';
import {
  currentRound,
  isDraft,
  rankDeltas,
  recordLabel,
  sortStandings,
  standingsBeforeRound,
  topMover,
} from '@/features/events/eventLogic';
import { alpha, medalColors } from '@/features/events/parts';

export function EventCinematic({ kind, event, onDone }: { kind: CinematicKind; event: EventResponse; onDone: () => void }) {
  switch (kind) {
    case 'shuffle':
      return <ShuffleCinematic event={event} onDone={onDone} />;
    case 'opening':
      return <OpeningCinematic event={event} onDone={onDone} />;
    case 'reseed':
      return <ReseedCinematic event={event} onDone={onDone} />;
    case 'closing':
      return <ClosingCinematic event={event} onDone={onDone} />;
  }
}

const tileGridSize = (count: number) => (count <= 4 ? 64 : count <= 8 ? 52 : 44);

// ---------------------------------------------------------------------------
// Shuffle

type ShufflePhase = 'shuffle' | 'pods' | 'ready';
const SHUFFLE: Schedule<ShufflePhase> = [
  ['shuffle', 1500],
  ['pods', 2400],
  ['ready', 1000],
];

function ShuffleCinematic({ event, onDone }: { event: EventResponse; onDone: () => void }) {
  const pods = event.rounds.find((r) => r.round_number === 1)?.pods ?? [];
  const size = tileGridSize(event.players.length);
  return (
    <CinematicStage schedule={SHUFFLE} onDone={onDone}>
      {(phase) =>
        phase === 'shuffle' ? (
          <Phase>
            <Pulse>
              <Text style={cinemaStyles.heading}>Shuffling Players…</Text>
            </Pulse>
            <View style={styles.grid}>
              {event.players.map((p, i) => (
                <Bounce key={p.player_id} index={i}>
                  <CinematicPlayerTile player={p} size={size} />
                </Bounce>
              ))}
            </View>
          </Phase>
        ) : phase === 'pods' ? (
          <PodsReveal
            event={event}
            pods={pods}
            title={<Text style={[cinemaStyles.heading, { color: colors.success }]}>{isDraft(event) ? 'Matches Set!' : 'Pods Assigned!'}</Text>}
          />
        ) : (
          <Phase>
            <Animated.View entering={FadeInDown.springify()} style={[cinemaStyles.pill, styles.readyPill]}>
              <Text style={[cinemaStyles.pillText, { color: colors.success }]}>Ready!</Text>
            </Animated.View>
          </Phase>
        )
      }
    </CinematicStage>
  );
}

/** Web's shuffle-bounce: each tile hops on its own rhythm */
function Bounce({ index, children }: { index: number; children: ReactNode }) {
  const y = useSharedValue(0);
  const r = useSharedValue(0);
  useEffect(() => {
    const delay = (index * 120) % 800;
    const step = 250 + (index % 3) * 75;
    y.value = withDelay(delay, withRepeat(withSequence(withTiming(-12, { duration: step }), withTiming(6, { duration: step }), withTiming(-4, { duration: step })), -1, true));
    r.value = withDelay(delay, withRepeat(withSequence(withTiming(-4, { duration: step }), withTiming(3, { duration: step })), -1, true));
  }, [index, y, r]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }, { rotate: `${r.value}deg` }] }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

function Pulse({ children }: { children: ReactNode }) {
  const opacity = useSharedValue(1);
  useEffect(() => {
    opacity.value = withRepeat(withSequence(withTiming(0.55, { duration: 600 }), withTiming(1, { duration: 600 })), -1);
  }, [opacity]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

// ---------------------------------------------------------------------------
// Opening

type OpeningPhase = 'intro' | 'rollCall' | 'seeding' | 'pods' | 'settled';
const OPENING: Schedule<OpeningPhase> = [
  ['intro', 3000],
  ['rollCall', 3500],
  ['seeding', 2500],
  ['pods', 4000],
  ['settled', 2200],
];

function OpeningCinematic({ event, onDone }: { event: EventResponse; onDone: () => void }) {
  const pods = event.rounds.find((r) => r.round_number === 1)?.pods ?? [];
  const size = tileGridSize(event.players.length);
  return (
    <CinematicStage
      schedule={OPENING}
      onDone={onDone}
      corner={<RoundDots total={event.round_count} current={1} completed={0} />}
    >
      {(phase) => {
        switch (phase) {
          case 'intro':
            return (
              <Phase>
                <SlamText size={40}>{event.name}</SlamText>
                <Animated.Text entering={FadeInDown.delay(500).duration(600)} style={cinemaStyles.sub}>
                  {event.players.length} Players · {event.round_count} Rounds
                </Animated.Text>
              </Phase>
            );
          case 'rollCall':
            return (
              <Phase>
                <View style={styles.grid}>
                  {event.players.map((p, i) => (
                    <Animated.View key={p.player_id} entering={ZoomIn.delay(i * 150).springify().stiffness(300).damping(20)}>
                      <CinematicPlayerTile player={p} size={size} />
                    </Animated.View>
                  ))}
                </View>
              </Phase>
            );
          case 'seeding':
            return <Interstitial text="Seeding Pods" players={event.players} />;
          case 'pods':
            return <PodsReveal event={event} pods={pods} />;
          case 'settled':
            return <Settled round={1} total={event.round_count} completed={0} />;
        }
      }}
    </CinematicStage>
  );
}

// ---------------------------------------------------------------------------
// Reseed

type ReseedPhase = 'complete' | 'standings' | 'reseeding' | 'pods' | 'settled';
const RESEED: Schedule<ReseedPhase> = [
  ['complete', 2500],
  ['standings', 5000],
  ['reseeding', 2500],
  ['pods', 4000],
  ['settled', 2200],
];

/** Before the round's points, then (after a beat) after them, so rows visibly move */
const SHIFT_DELAY_MS = 1500;

function useShift(before: EventStandingsEntry[], after: EventStandingsEntry[]) {
  const [shifted, setShifted] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setShifted(true), SHIFT_DELAY_MS);
    return () => clearTimeout(timer);
  }, []);
  const deltas = useMemo(() => rankDeltas(before, after), [before, after]);
  return {
    rows: shifted ? sortStandings(after) : sortStandings(before),
    deltas: shifted ? deltas : undefined,
    topMoverId: topMover(deltas),
  };
}

function ShiftPhase({
  event,
  before,
  title,
  color,
}: {
  event: EventResponse;
  before: EventStandingsEntry[];
  title: string;
  color: string;
}) {
  const shift = useShift(before, event.standings);
  return (
    <StandingsShift title={title} color={color} event={event} rows={shift.rows} deltas={shift.deltas} topMoverId={shift.topMoverId} />
  );
}

function ReseedCinematic({ event, onDone }: { event: EventResponse; onDone: () => void }) {
  const finished = event.current_round - 1;
  const before = useMemo(() => standingsBeforeRound(event.standings, finished), [event.standings, finished]);
  const pods = currentRound(event)?.pods ?? [];
  const { seeds, points } = useMemo(() => {
    const ranked = sortStandings(event.standings);
    return {
      seeds: Object.fromEntries(ranked.map((s, i) => [s.player_id, i + 1])),
      points: Object.fromEntries(ranked.map((s) => [s.player_id, s.total_points])),
    };
  }, [event.standings]);

  return (
    <CinematicStage
      schedule={RESEED}
      onDone={onDone}
      corner={<RoundDots total={event.round_count} current={event.current_round} completed={finished} />}
    >
      {(phase) => {
        switch (phase) {
          case 'complete':
            return (
              <Phase>
                <Badge color={colors.success}>
                  <Check color={colors.success} size={40} />
                </Badge>
                <SlamText size={34}>Round {finished} Complete</SlamText>
              </Phase>
            );
          case 'standings':
            return <ShiftPhase event={event} before={before} title="Standings" color={colors.primary} />;
          case 'reseeding':
            return <Interstitial text="Reseeding" players={event.players} />;
          case 'pods':
            return <PodsReveal event={event} pods={pods} seeds={seeds} points={isDraft(event) ? undefined : points} />;
          case 'settled':
            return <Settled round={event.current_round} total={event.round_count} completed={finished} />;
        }
      }}
    </CinematicStage>
  );
}

// ---------------------------------------------------------------------------
// Closing

type ClosingPhase = 'final' | 'standings' | 'champion' | 'podium' | 'done';
const CLOSING: Schedule<ClosingPhase> = [
  ['final', 2500],
  ['standings', 5000],
  ['champion', 4500],
  ['podium', 5000],
  ['done', 2500],
];

function ClosingCinematic({ event, onDone }: { event: EventResponse; onDone: () => void }) {
  const before = useMemo(() => standingsBeforeRound(event.standings, event.round_count), [event.standings, event.round_count]);
  const final = useMemo(() => sortStandings(event.standings), [event.standings]);
  const champion = final[0];
  const dots = <RoundDots total={event.round_count} current={event.round_count} completed={event.round_count} />;

  return (
    <CinematicStage schedule={CLOSING} onDone={onDone} corner={dots}>
      {(phase) => {
        switch (phase) {
          case 'final':
            return (
              <Phase>
                <Badge color={cinemaColors.gold}>
                  <Trophy color={cinemaColors.gold} size={40} />
                </Badge>
                <SlamText size={34}>{isDraft(event) ? 'Draft Complete' : 'Tournament Complete'}</SlamText>
              </Phase>
            );
          case 'standings':
            return <ShiftPhase event={event} before={before} title="Final Standings" color={cinemaColors.gold} />;
          case 'champion':
            return champion ? <Champion event={event} entry={champion} /> : <Phase>{null}</Phase>;
          case 'podium':
            return <Podium event={event} top={final.slice(0, 3)} />;
          case 'done':
            return (
              <Phase>
                <Animated.View
                  entering={FadeInDown.springify()}
                  style={[cinemaStyles.pill, { borderColor: alpha(cinemaColors.gold, 0.4), backgroundColor: alpha(cinemaColors.gold, 0.1) }]}
                >
                  <Text style={[cinemaStyles.pillText, { color: cinemaColors.gold }]} numberOfLines={2}>
                    {event.name} — Complete
                  </Text>
                </Animated.View>
                {dots}
              </Phase>
            );
        }
      }}
    </CinematicStage>
  );
}

const statLine = (event: EventResponse, entry: EventStandingsEntry) =>
  isDraft(event) ? recordLabel(entry) : `${entry.total_points} pts · ${entry.wins}W · ${entry.kills}K`;

function Champion({ event, entry }: { event: EventResponse; entry: EventStandingsEntry }) {
  const player = event.players.find((p) => p.player_id === entry.player_id);
  const scale = useSharedValue(0);
  const turn = useSharedValue(-10);
  useEffect(() => {
    scale.value = withSpring(1, { stiffness: 150, damping: 15 });
    turn.value = withSpring(0, { stiffness: 150, damping: 15 });
  }, [scale, turn]);
  const avatarStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }, { rotate: `${turn.value}deg` }] }));

  return (
    <Phase>
      <View pointerEvents="none" style={styles.goldGlow} />
      <Animated.Text entering={FadeInDown.delay(300).springify()} style={styles.championLabel}>
        Champion
      </Animated.Text>
      <Animated.View style={avatarStyle}>
        <View style={styles.goldRing}>
          <PlayerAvatar name={entry.player_name} customAvatar={player?.avatar} size={128} />
        </View>
        <Animated.View entering={ZoomIn.delay(600).springify()} style={styles.crown}>
          <Crown color={colors.background} size={24} />
        </Animated.View>
      </Animated.View>
      <SlamText size={40} color={cinemaColors.gold}>
        {entry.player_name}
      </SlamText>
      <Animated.Text entering={FadeInDown.delay(800).duration(600)} style={styles.championStats}>
        {statLine(event, entry)}
      </Animated.Text>
    </Phase>
  );
}

const PODIUM = [
  { rank: 2, height: 110, delay: 300, color: medalColors.silver, label: '2nd' },
  { rank: 1, height: 150, delay: 100, color: medalColors.gold, label: '1st' },
  { rank: 3, height: 80, delay: 500, color: medalColors.bronze, label: '3rd' },
] as const;

function Podium({ event, top }: { event: EventResponse; top: EventStandingsEntry[] }) {
  return (
    <Phase>
      <Text style={cinemaStyles.heading}>Final Results</Text>
      <View style={styles.podium}>
        {PODIUM.map((slot) => {
          const entry = top[slot.rank - 1];
          if (!entry) return null;
          return <PodiumSlot key={slot.rank} event={event} entry={entry} {...slot} />;
        })}
      </View>
    </Phase>
  );
}

function PodiumSlot({
  event,
  entry,
  rank,
  height,
  delay,
  color,
  label,
}: {
  event: EventResponse;
  entry: EventStandingsEntry;
  rank: number;
  height: number;
  delay: number;
  color: string;
  label: string;
}) {
  const player = event.players.find((p) => p.player_id === entry.player_id);
  const grow = useSharedValue(0);
  useEffect(() => {
    grow.value = withDelay(delay + 200, withSpring(height, { stiffness: 150, damping: 20 }));
  }, [grow, delay, height]);
  const block = useAnimatedStyle(() => ({ height: grow.value }));
  const avatar = rank === 1 ? 72 : 52;

  return (
    <Animated.View entering={FadeInDown.delay(delay).springify().stiffness(200).damping(20)} style={styles.slot}>
      <View style={[styles.slotRing, { backgroundColor: color }]}>
        <PlayerAvatar name={entry.player_name} customAvatar={player?.avatar} size={avatar} />
      </View>
      <Text style={[styles.slotName, { color }]} numberOfLines={1}>
        {entry.player_name}
      </Text>
      <Text style={styles.slotStat}>{isDraft(event) ? recordLabel(entry) : `${entry.total_points} pts`}</Text>
      <Animated.View style={[styles.block, { borderColor: alpha(color, 0.5), backgroundColor: alpha(color, 0.12) }, block]}>
        <Text style={[styles.blockLabel, { color }]}>{label}</Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.lg, maxWidth: 360 },
  readyPill: { borderColor: alpha(colors.success, 0.4), backgroundColor: alpha(colors.success, 0.1) },
  goldGlow: {
    position: 'absolute',
    width: 320,
    height: 320,
    borderRadius: 160,
    backgroundColor: alpha(cinemaColors.gold, 0.08),
    boxShadow: `0 0 120px ${alpha(cinemaColors.gold, 0.25)}`,
  },
  championLabel: { color: alpha(cinemaColors.gold, 0.7), fontSize: 18, fontWeight: '800', letterSpacing: 6, textTransform: 'uppercase' },
  goldRing: { padding: 5, borderRadius: 999, backgroundColor: cinemaColors.gold },
  crown: {
    position: 'absolute',
    top: -6,
    right: -6,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: cinemaColors.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  championStats: { color: alpha(cinemaColors.gold, 0.6), fontSize: 16, fontVariant: ['tabular-nums'] },
  podium: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: spacing.md },
  slot: { width: 100, alignItems: 'center', gap: spacing.xs },
  slotRing: { padding: 3, borderRadius: 999 },
  slotName: { fontSize: 15, fontWeight: '800', maxWidth: 100 },
  slotStat: { color: alpha(colors.text, 0.6), fontSize: 12, fontVariant: ['tabular-nums'] },
  block: {
    width: '100%',
    borderTopWidth: 3,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
    alignItems: 'center',
    paddingTop: spacing.sm,
    overflow: 'hidden',
  },
  blockLabel: { fontSize: 22, fontWeight: '900' },
});
