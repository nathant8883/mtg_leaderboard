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
import { eventPlayerPhoto } from '@podpal/core';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { View } from 'react-native';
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

import type { CinematicKind } from '@/features/events/cinematicLogic';
import { CinematicStage, type Schedule } from '@/features/events/cinematics/CinematicStage';
import {
  Badge,
  CinematicPlayerTile,
  Interstitial,
  Phase,
  Pill,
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
import { alpha, useRankColor } from '@/features/events/parts';
import { makeStyles, useTheme } from '@/theme';
import { Avatar, Icon, Text } from '@/ui';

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
  const styles = useStyles();
  const pods = event.rounds.find((r) => r.round_number === 1)?.pods ?? [];
  const size = tileGridSize(event.players.length);
  return (
    <CinematicStage schedule={SHUFFLE} onDone={onDone}>
      {(phase) =>
        phase === 'shuffle' ? (
          <Phase>
            <Pulse>
              <Text variant="displayM" align="center">
                Shuffling Players…
              </Text>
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
            title={
              <Text variant="displayM" align="center" color="signalGain">
                {isDraft(event) ? 'Matches Set!' : 'Pods Assigned!'}
              </Text>
            }
          />
        ) : (
          <Phase>
            <Pill>Ready!</Pill>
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
  const styles = useStyles();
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
                <Animated.View entering={FadeInDown.delay(500).duration(600)}>
                  <Text variant="title" align="center" color="textSecondary">
                    {event.players.length} Players · {event.round_count} Rounds
                  </Text>
                </Animated.View>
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
  accent,
}: {
  event: EventResponse;
  before: EventStandingsEntry[];
  title: string;
  accent?: boolean;
}) {
  const shift = useShift(before, event.standings);
  return (
    <StandingsShift title={title} accent={accent} event={event} rows={shift.rows} deltas={shift.deltas} topMoverId={shift.topMoverId} />
  );
}

function ReseedCinematic({ event, onDone }: { event: EventResponse; onDone: () => void }) {
  const { colors } = useTheme();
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
                <Badge>
                  <Icon name="check" size={40} color={colors.signalGain} />
                </Badge>
                <SlamText size={34}>Round {finished} Complete</SlamText>
              </Phase>
            );
          case 'standings':
            return <ShiftPhase event={event} before={before} title="Standings" />;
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
  const { colors } = useTheme();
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
                <Badge tone="accent">
                  <Icon name="crown" size={40} color={colors.accent} />
                </Badge>
                <SlamText size={34}>{isDraft(event) ? 'Draft Complete' : 'Tournament Complete'}</SlamText>
              </Phase>
            );
          case 'standings':
            return <ShiftPhase event={event} before={before} title="Final Standings" accent />;
          case 'champion':
            return champion ? <Champion event={event} entry={champion} /> : <Phase>{null}</Phase>;
          case 'podium':
            return <Podium event={event} top={final.slice(0, 3)} />;
          case 'done':
            return (
              <Phase>
                <Pill tone="accent">{event.name} — Complete</Pill>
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
  const styles = useStyles();
  const { colors } = useTheme();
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
      <View pointerEvents="none" style={styles.glow} />
      <Animated.View entering={FadeInDown.delay(300).springify()}>
        <Text variant="displayS" color="accent">
          Champion
        </Text>
      </Animated.View>
      <Animated.View style={avatarStyle}>
        <View style={styles.ring}>
          <Avatar name={entry.player_name} src={eventPlayerPhoto(player?.avatar)} size={128} decorative />
        </View>
        <Animated.View entering={ZoomIn.delay(600).springify()} style={styles.crown}>
          <Icon name="crown" size={24} color={colors.textInverse} />
        </Animated.View>
      </Animated.View>
      <SlamText size={40} accent>
        {entry.player_name}
      </SlamText>
      <Animated.View entering={FadeInDown.delay(800).duration(600)}>
        <Text variant="statS" color="textSecondary">
          {statLine(event, entry)}
        </Text>
      </Animated.View>
    </Phase>
  );
}

const PODIUM = [
  { rank: 2, height: 110, delay: 300, label: '2nd' },
  { rank: 1, height: 150, delay: 100, label: '1st' },
  { rank: 3, height: 80, delay: 500, label: '3rd' },
] as const;

function Podium({ event, top }: { event: EventResponse; top: EventStandingsEntry[] }) {
  const styles = useStyles();
  return (
    <Phase>
      <Text variant="displayM" align="center">
        Final Results
      </Text>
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
  label,
}: {
  event: EventResponse;
  entry: EventStandingsEntry;
  rank: number;
  height: number;
  delay: number;
  label: string;
}) {
  const styles = useStyles();
  const color = useRankColor()(rank);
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
        <Avatar name={entry.player_name} src={eventPlayerPhoto(player?.avatar)} size={avatar} decorative />
      </View>
      <Text style={[styles.slotName, { color }]} numberOfLines={1}>
        {entry.player_name}
      </Text>
      <Text variant="statS" color="textSecondary">
        {isDraft(event) ? recordLabel(entry) : `${entry.total_points} pts`}
      </Text>
      <Animated.View style={[styles.block, { borderColor: alpha(color, 0.5), backgroundColor: alpha(color, 0.12) }, block]}>
        <Text style={[styles.blockLabel, { color }]}>{label}</Text>
      </Animated.View>
    </Animated.View>
  );
}

const useStyles = makeStyles(({ colors, radius, space, type }) => ({
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space[4], maxWidth: 360 },
  glow: {
    position: 'absolute',
    width: 320,
    height: 320,
    borderRadius: radius.full,
    backgroundColor: colors.accentSoft,
    boxShadow: `0 0 120px ${alpha(colors.accent, 0.25)}`,
  },
  ring: { padding: 5, borderRadius: radius.full, backgroundColor: colors.accent },
  crown: {
    position: 'absolute',
    top: -6,
    right: -6,
    width: 44,
    height: 44,
    borderRadius: radius.full,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  podium: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: space[3] },
  slot: { width: 100, alignItems: 'center', gap: space[1] },
  slotRing: { padding: 3, borderRadius: radius.full },
  slotName: { fontFamily: type.displayS.fontFamily, fontSize: 15, lineHeight: 20, maxWidth: 100 },
  block: {
    width: '100%',
    borderTopWidth: 3,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderTopLeftRadius: radius.sm,
    borderTopRightRadius: radius.sm,
    alignItems: 'center',
    paddingTop: space[2],
    overflow: 'hidden',
  },
  blockLabel: { fontFamily: type.displayM.fontFamily, fontSize: 22, lineHeight: 26 },
}));
