/**
 * The event's scenes on the phone, the same frames as web's (packages/core, from the design's
 * fx/tv.js). Every player is a card:
 *
 * - Shuffle: the organiser pressed Start. The deal, ending on Start round 1.
 * - Opening: the event started since this device last saw it. The same deal.
 * - Reseed: a round ended. The standings move, the biggest climber is marked, the next round is dealt.
 * - Closing: the event ended. Third, second and first turned over; the winner over their commander's art.
 *
 * A tap anywhere skips the rest; all but the organiser's deal close by themselves once played.
 */
import type { EventResponse } from '@podpal/api-client';
import {
  eventPlayerPhoto,
  SCENE_CARD_HEIGHT,
  SCENE_CARD_WIDTH,
  SCENE_CHAMP_LENGTH,
  sceneBoardLayout,
  sceneChampFrame,
  sceneChampionPlan,
  sceneChampLayout,
  sceneDealLayout,
  sceneDealPlan,
  sceneDeckFallback,
  sceneDeckOf,
  sceneHead,
  sceneOpenFrame,
  sceneOpenTimes,
  sceneReseedFrame,
  sceneReseedTimes,
  sceneStandingsPlan,
  sceneSubline,
  type SceneDeckFallback,
  type SceneReseedFrame,
} from '@podpal/core';
import { decksGetAllDecksOptions } from '@podpal/api-client/query';
import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import type { CinematicKind } from '@/features/events/cinematicLogic';
import { SceneCardView, SceneDots, SceneHead, ScenePod, SceneScreen, type SceneRing } from '@/features/events/cinematics/parts';
import { useSceneFrame, useSceneStage } from '@/features/events/cinematics/sceneFrame';
import { useAuth } from '@/lib/auth/AuthProvider';
import { makeStyles, useTheme } from '@/theme';
import { alpha, Avatar, Button, Icon, Text, useReducedMotion } from '@/ui';

export function EventCinematic({ kind, event, onDone }: { kind: CinematicKind; event: EventResponse; onDone: () => void }) {
  // Players who have not brought a deck to the event yet show one of theirs from the pod
  const { player } = useAuth();
  const decks = useQuery({ ...decksGetAllDecksOptions(), enabled: !!player?.current_pod_id });
  const fallback = useMemo(() => sceneDeckFallback(decks.data ?? []), [decks.data]);
  switch (kind) {
    case 'shuffle':
      return <DealScene event={event} onDone={onDone} onStart={onDone} fallback={fallback} />;
    case 'opening':
      return <DealScene event={event} onDone={onDone} fallback={fallback} />;
    case 'reseed':
      return <ReseedScene event={event} onDone={onDone} fallback={fallback} />;
    case 'closing':
      return <ChampionScene event={event} onDone={onDone} fallback={fallback} />;
  }
}

// ---------------------------------------------------------------------------
// The deal

function DealScene({
  event,
  onDone,
  onStart,
  fallback,
}: {
  event: EventResponse;
  onDone: () => void;
  /** The organiser's deal ends on Start round 1, and waits for it */
  onStart?: () => void;
  fallback?: SceneDeckFallback;
}) {
  const stage = useSceneStage();
  const reduced = useReducedMotion();
  const plan = useMemo(() => sceneDealPlan(event, 1, fallback), [event, fallback]);
  const layout = useMemo(() => sceneDealLayout(stage, plan.podSizes, event.name, event.round_count), [stage, plan, event.name, event.round_count]);
  const frameAt = useCallback((t: number) => sceneOpenFrame(t, plan, layout, reduced), [plan, layout, reduced]);
  const frame = useSceneFrame(frameAt, sceneOpenTimes(plan).length, { onDone: onStart ? undefined : onDone });
  const go = useAnimatedStyle(() => {
    const at = frame.get().go;
    return { opacity: at.opacity, transform: [{ translateY: at.y }] };
  });

  return (
    <SceneScreen onSkip={onDone}>
      <SceneHead frame={frame} name={event.name} sub={sceneSubline(event.players.length, event.round_count)} layout={layout.head} stageWidth={stage.width} />
      <SceneDots frame={frame} rounds={event.round_count} done={0} current={1} label="Round 1" layout={layout.dots} />
      {layout.pods.map((_, index) => (
        <ScenePod key={index} frame={frame} index={index} layout={layout} name={plan.podNames[index]} />
      ))}
      {plan.cards.map((card, index) => (
        <SceneCardView key={card.player_id} frame={frame} index={index} card={card} seed={index + 1} />
      ))}
      {onStart && layout.go ? (
        <Animated.View style={[{ position: 'absolute', left: layout.go.x, top: layout.go.y, width: layout.go.w }, go]}>
          <Button block onPress={onStart}>
            Start round 1
          </Button>
        </Animated.View>
      ) : null}
    </SceneScreen>
  );
}

// ---------------------------------------------------------------------------
// Between rounds

/** What the rows and the dots say: it changes as the scene plays, a few times a second at most */
interface ReseedWords {
  key: string;
  ranks: number[];
  points: string[];
  label: string;
}

function ReseedScene({ event, onDone, fallback }: { event: EventResponse; onDone: () => void; fallback?: SceneDeckFallback }) {
  const styles = useStyles();
  const stage = useSceneStage();
  const reduced = useReducedMotion();
  const round = event.current_round;
  const draft = event.event_type === 'draft';
  const standings = useMemo(() => sceneStandingsPlan(event, round - 1), [event, round]);
  const plan = useMemo(() => sceneDealPlan(event, round, fallback), [event, round, fallback]);
  const layout = useMemo(() => sceneDealLayout(stage, plan.podSizes, event.name, event.round_count), [stage, plan, event.name, event.round_count]);
  const board = useMemo(() => sceneBoardLayout(stage, standings.rows.length), [stage, standings.rows.length]);
  const frameAt = useCallback(
    (t: number) => sceneReseedFrame(t, standings.rows, standings.climber, board, plan, layout, round, reduced),
    [standings, board, plan, layout, round, reduced],
  );

  const [words, setWords] = useState<ReseedWords>({ key: '', ranks: [], points: [], label: '' });
  const wordsKey = useRef('');
  const onFrame = useCallback(
    (frame: SceneReseedFrame) => {
      const ranks = frame.rows.map((row) => row.rank);
      const points = frame.rows.map((row, index) =>
        draft ? (row.counted ? standings.rows[index].toScore : standings.rows[index].fromScore) : String(row.points),
      );
      const key = `${ranks.join()}|${points.join()}|${frame.dots.label}`;
      if (key === wordsKey.current) return;
      wordsKey.current = key;
      setWords({ key, ranks, points, label: frame.dots.label });
    },
    [draft, standings],
  );
  const frame = useSceneFrame(frameAt, sceneReseedTimes(plan).length, { onDone, onFrame });
  const boardStyle = useAnimatedStyle(() => {
    const at = frame.get().board;
    return { opacity: at.opacity, transform: [{ translateY: at.y }] };
  });
  const faceOf = (playerId: string) =>
    sceneDeckOf(event, playerId, fallback).art ?? eventPlayerPhoto(event.players.find((player) => player.player_id === playerId)?.avatar);
  const seedOf = (playerId: string) => {
    const row = standings.rows.find((candidate) => candidate.player_id === playerId);
    return row ? row.after + 1 : undefined;
  };

  return (
    <SceneScreen onSkip={onDone}>
      <SceneHead frame={frame} name={event.name} layout={layout.head} stageWidth={stage.width} />
      <SceneDots frame={frame} rounds={event.round_count} done={round - 1} current={round} label={words.label} layout={layout.dots} />

      <Animated.View style={[StyleSheet.absoluteFill, boardStyle]} pointerEvents="none">
        <Text style={[styles.boardTitle, { left: board.title.x, top: board.title.y, fontSize: board.title.size, lineHeight: Math.round(board.title.size * 1.15) }]}>
          Standings
        </Text>
        {standings.rows.map((row, index) => (
          <SceneRow
            key={row.player_id}
            frame={frame}
            index={index}
            name={row.name}
            face={faceOf(row.player_id)}
            moved={row.before - row.after}
            rank={words.ranks[index] ?? row.before + 1}
            points={words.points[index] ?? ''}
            width={board.rowWidth}
            height={board.rowHeight}
            scale={board.scale}
          />
        ))}
      </Animated.View>

      {layout.pods.map((_, index) => (
        <ScenePod key={index} frame={frame} index={index} layout={layout} name={plan.podNames[index]} />
      ))}
      {plan.cards.map((card, index) => (
        <SceneCardView key={card.player_id} frame={frame} index={index} card={card} seed={seedOf(card.player_id)} />
      ))}
    </SceneScreen>
  );
}

/** A player's row in the standings: placed and scaled by the frame, picked out when they climbed the most */
function SceneRow({
  frame,
  index,
  name,
  face,
  moved,
  rank,
  points,
  width,
  height,
  scale,
}: {
  frame: SharedValue<SceneReseedFrame>;
  index: number;
  name: string;
  face: string | null;
  /** Places climbed; negative, fallen */
  moved: number;
  rank: number;
  points: string;
  width: number;
  height: number;
  scale: number;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const place = useAnimatedStyle(() => {
    const row = frame.get().rows[index];
    return {
      opacity: row ? row.opacity : 0,
      zIndex: row?.climber ? 5 : 1,
      transform: [{ translateX: row ? row.x : 0 }, { translateY: row ? row.y : 0 }, { scale }],
    };
  });
  const climber = useAnimatedStyle(() => ({ opacity: frame.get().rows[index]?.climber ? 1 : 0 }));
  const mark = useAnimatedStyle(() => ({ opacity: frame.get().rows[index]?.movedOpacity ?? 0 }));
  const tone = moved > 0 ? colors.signalGain : colors.signalLoss;

  return (
    <Animated.View style={[styles.row, { width, height }, place]}>
      <Animated.View style={[styles.climber, climber]} />
      <Text style={styles.rank}>{rank}</Text>
      <Avatar name={name} src={face} size={30} decorative />
      <Text style={styles.rowName} numberOfLines={1}>
        {name}
      </Text>
      {moved !== 0 ? (
        <Animated.View style={[styles.moved, mark]}>
          <View style={moved > 0 ? styles.up : undefined}>
            <Icon name="chevron" size={14} color={tone} />
          </View>
          <Text style={[styles.movedText, { color: tone }]}>{Math.abs(moved)}</Text>
        </Animated.View>
      ) : null}
      <Text style={styles.points}>{points}</Text>
    </Animated.View>
  );
}

// ---------------------------------------------------------------------------
// The end

const RINGS: SceneRing[] = ['mythic', 'rare', 'uncommon'];
// Second on the left, first in the middle, third on the right
const SPOT_OF = [1, 0, 2];

function ChampionScene({ event, onDone, fallback }: { event: EventResponse; onDone: () => void; fallback?: SceneDeckFallback }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const stage = useSceneStage();
  const reduced = useReducedMotion();
  const plan = useMemo(() => sceneChampionPlan(event), [event]);
  const cards = useMemo(
    () => plan.podium.map((place) => ({ player_id: place.player_id, name: place.name, ...sceneDeckOf(event, place.player_id, fallback) })),
    [plan, event, fallback],
  );
  const champion = cards[0];
  const layout = useMemo(() => sceneChampLayout(stage, champion?.name ?? ''), [stage, champion?.name]);
  const head = useMemo(() => sceneHead(stage, event.name, event.round_count), [stage, event.name, event.round_count]);
  const frameAt = useCallback(
    (t: number) => {
      const at = sceneChampFrame(t, cards.length, layout, head, reduced);
      return {
        head: at.head,
        cards: at.podium.map((place) => place.card),
        rings: at.podium.map((place) => place.ringed),
        places: at.podium.map((place) => place.place.opacity),
        art: at.art,
        lines: at.lines,
      };
    },
    [cards.length, layout, head, reduced],
  );
  const frame = useSceneFrame(frameAt, SCENE_CHAMP_LENGTH, { onDone });
  const art = useAnimatedStyle(() => {
    const at = frame.get().art;
    return { opacity: at.opacity, transform: [{ scale: at.scale }] };
  });
  const text = layout.text;
  const canvas = colors.bgCanvas;
  const scrim = `linear-gradient(${text.align === 'left' ? 90 : 180}deg, ${alpha(canvas, 0.55)} 0%, ${alpha(canvas, 0.75)} 40%, ${alpha(canvas, 0.96)} 62%, ${canvas} 100%)`;

  return (
    <SceneScreen onSkip={onDone}>
      {champion?.art ? (
        <Animated.View style={[styles.art, art]} pointerEvents="none">
          <Image source={champion.art} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition={{ top: '30%', left: '50%' }} />
          <View style={[StyleSheet.absoluteFill, { backgroundImage: scrim }]} />
        </Animated.View>
      ) : null}

      <SceneHead frame={frame} name={event.name} layout={head} stageWidth={stage.width} />

      {cards.map((card, index) => {
        const spot = layout.podium[SPOT_OF[index]];
        const width = SCENE_CARD_WIDTH * layout.podiumScale;
        return (
          <ScenePlace
            key={card.player_id}
            frame={frame}
            index={index}
            word={plan.podium[index].place}
            color={index === 0 ? colors.rarityMythic : index === 1 ? colors.rarityRare : colors.rarityUncommon}
            left={spot.x - width / 2}
            top={spot.y + (SCENE_CARD_HEIGHT * layout.podiumScale) / 2 + layout.placeGap}
            width={width}
            size={layout.placeSize}
          />
        );
      })}

      {cards.map((card, index) => (
        <SceneCardView key={card.player_id} frame={frame} index={index} card={card} ring={RINGS[index]} />
      ))}

      {champion ? (
        <View
          style={[styles.champ, { left: text.align === 'left' ? text.x : text.x - text.maxWidth / 2, top: text.y, width: text.maxWidth }, text.align === 'center' && styles.centre]}
          pointerEvents="none"
        >
          <ChampLine frame={frame} index={0}>
            <Text style={[styles.champLabel, { fontSize: text.label, lineHeight: Math.round(text.label * 1.2) }]}>Champion</Text>
          </ChampLine>
          <ChampLine frame={frame} index={1}>
            <Text style={[styles.champWho, { fontSize: text.who, lineHeight: Math.round(text.who * 1.1), marginTop: text.who * 0.11 }]} numberOfLines={1}>
              {champion.name}
            </Text>
          </ChampLine>
          {champion.line ? (
            <ChampLine frame={frame} index={2}>
              <Text style={[styles.champLine, { fontSize: text.line, lineHeight: Math.round(text.line * 1.2), marginTop: text.line * 0.8 }]} numberOfLines={1}>
                {champion.line}
              </Text>
            </ChampLine>
          ) : null}
          <ChampLine frame={frame} index={3}>
            <View style={[styles.champStats, { marginTop: text.stats * 1.4, gap: text.stats }]}>
              {plan.figures.map((figure) => (
                <Text key={figure.word} style={[styles.champStat, { fontSize: text.stats, lineHeight: Math.round(text.stats * 1.6) }]}>
                  <Text style={[styles.champFigure, { fontSize: text.stats * 1.44 }]}>{figure.value}</Text> {figure.word}
                </Text>
              ))}
            </View>
          </ChampLine>
        </View>
      ) : null}
    </SceneScreen>
  );
}

interface ChampFrame {
  places: readonly number[];
  lines: readonly { opacity: number; x: number }[];
}

/** "1st" under a card on the podium */
function ScenePlace<F extends ChampFrame>({
  frame,
  index,
  word,
  color,
  left,
  top,
  width,
  size,
}: {
  frame: SharedValue<F>;
  index: number;
  word: string;
  color: string;
  left: number;
  top: number;
  width: number;
  size: number;
}) {
  const styles = useStyles();
  const style = useAnimatedStyle(() => ({ opacity: frame.get().places[index] ?? 0 }));
  return (
    <Animated.View style={[styles.place, { left, top, width }, style]} pointerEvents="none">
      <Text style={[styles.placeText, { color, fontSize: size, lineHeight: Math.round(size * 1.2) }]}>{word}</Text>
    </Animated.View>
  );
}

/** One line of the champion's words, sliding in after the one before */
function ChampLine<F extends ChampFrame>({ frame, index, children }: { frame: SharedValue<F>; index: number; children: ReactNode }) {
  const style = useAnimatedStyle(() => {
    const line = frame.get().lines[index];
    return { opacity: line ? line.opacity : 0, transform: [{ translateX: line ? line.x : 0 }] };
  });
  return <Animated.View style={style}>{children}</Animated.View>;
}

const useStyles = makeStyles(({ colors, radius, type }) => ({
  boardTitle: { position: 'absolute', fontFamily: type.displayXl.fontFamily, color: colors.textPrimary },
  row: {
    position: 'absolute',
    left: 0,
    top: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 16,
    overflow: 'hidden',
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: alpha(colors.textPrimary, 0.05),
    backgroundColor: colors.bgSurface,
    transformOrigin: 'left top',
  },
  // The biggest climber
  climber: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderLeftWidth: 3,
    borderLeftColor: colors.accent,
    backgroundColor: alpha(colors.accent, 0.08),
  },
  rank: { width: 24, textAlign: 'center', fontFamily: type.displayXl.fontFamily, fontSize: 20, lineHeight: 24, color: colors.textSecondary },
  rowName: { flex: 1, minWidth: 0, fontFamily: type.title.fontFamily, fontSize: 18, lineHeight: 22, color: colors.textPrimary },
  moved: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  up: { transform: [{ rotate: '180deg' }] },
  movedText: { fontFamily: type.title.fontFamily, fontSize: 14, lineHeight: 17 },
  points: { minWidth: 40, textAlign: 'right', fontFamily: type.displayXl.fontFamily, fontSize: 22, lineHeight: 26, color: colors.textPrimary, fontVariant: ['tabular-nums'] },
  art: { position: 'absolute', top: -20, right: -20, bottom: -20, left: -20 },
  place: { position: 'absolute', alignItems: 'center' },
  placeText: { fontFamily: type.displayXl.fontFamily, textAlign: 'center' },
  champ: { position: 'absolute' },
  centre: { alignItems: 'center' },
  champLabel: { fontFamily: type.title.fontFamily, color: colors.rarityMythic },
  champWho: { fontFamily: type.displayXl.fontFamily, color: colors.textPrimary },
  champLine: { fontFamily: type.label.fontFamily, color: colors.textSecondary },
  champStats: { flexDirection: 'row', alignItems: 'baseline' },
  champStat: { fontFamily: type.label.fontFamily, color: colors.textSecondary },
  champFigure: { fontFamily: type.displayXl.fontFamily, color: colors.textPrimary },
}));
