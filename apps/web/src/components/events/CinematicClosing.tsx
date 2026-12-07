import { eventPlayerPhoto } from '@podpal/core';
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion';
import { useEffect, useMemo, useRef, useState } from 'react';

import type { EventPlayer, StandingsEntry, TournamentEvent } from '../../services/api';
import { Avatar, Icon } from '../../ui';
import { RankRow, RoundProgressDots } from './CinematicParts';
import { byPoints, draftRecord, plural, rankColor, rankMoves } from './ranks';

type ClosingPhase = 'final-round' | 'final-standings' | 'champion' | 'podium' | 'done';

interface CinematicClosingProps {
  event: TournamentEvent;
  /** The standings as they stood before the last round. */
  previousStandings?: StandingsEntry[];
  onComplete: () => void;
}

/** The event ends: the last standings shift, the champion, the podium. */
export function CinematicClosing({ event, previousStandings, onComplete }: CinematicClosingProps) {
  const [phase, setPhase] = useState<ClosingPhase>('final-round');
  const [showNewRanks, setShowNewRanks] = useState(false);
  // The live view re-renders on every poll: the timers must not start again when it does
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const draft = event.event_type === 'draft';
  const finalStandings = useMemo(() => byPoints(event.standings), [event.standings]);
  const oldStandings = useMemo(() => (previousStandings ? byPoints(previousStandings) : finalStandings), [previousStandings, finalStandings]);
  const { deltas, topMoverId } = useMemo(() => rankMoves(oldStandings, finalStandings), [oldStandings, finalStandings]);

  const findPlayer = (playerId: string) => event.players.find((player) => player.player_id === playerId);
  const champion = finalStandings[0];
  const championPlayer = champion ? findPlayer(champion.player_id) : undefined;
  const podium = finalStandings.slice(0, 3);

  useEffect(() => {
    const timers = [
      setTimeout(() => setPhase('final-standings'), 5000),
      // The old order holds for a moment before the rows move
      setTimeout(() => setShowNewRanks(true), 6600),
      setTimeout(() => setPhase('champion'), 12000),
      setTimeout(() => setPhase('podium'), 19000),
      setTimeout(() => setPhase('done'), 25000),
      setTimeout(() => onCompleteRef.current(), 28000),
    ];
    return () => timers.forEach(clearTimeout);
  }, []);

  const shown = showNewRanks ? finalStandings : oldStandings;
  // Second, first, third: the winner stands in the middle, highest
  const steps = [
    { entry: podium[1], rank: 2, delay: 0.3, height: 180 },
    { entry: podium[0], rank: 1, delay: 0.1, height: 240 },
    { entry: podium[2], rank: 3, delay: 0.5, height: 140 },
  ];

  return (
    <LayoutGroup>
      <div className="relative flex min-h-[60vh] w-full flex-col items-center justify-center overflow-hidden">
        <div className="absolute right-8 top-6 z-20">
          <RoundProgressDots totalRounds={event.round_count} currentRound={event.round_count} completedRounds={event.round_count} />
        </div>

        <AnimatePresence mode="wait">
          {phase === 'final-round' && (
            <motion.div
              key="final-round"
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ type: 'spring', stiffness: 200, damping: 20 }}
              className="flex flex-col items-center gap-6"
            >
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: 'spring', stiffness: 300, damping: 15, delay: 0.2 }}
                className="games-cine-badge games-cine-badge--accent size-24"
              >
                <Icon name="crown" size={48} />
              </motion.div>
              <h2 className="games-tv-name text-6xl">{event.name} complete</h2>
              <p className="text-2xl text-text-secondary">{plural(event.round_count, 'round')} played</p>
            </motion.div>
          )}

          {phase === 'final-standings' && (
            <motion.div
              key="final-standings"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.3 }}
              className="flex w-full max-w-4xl flex-col items-center gap-3 px-8"
            >
              <h3 className="games-tv-name mb-6 text-4xl text-accent">Final standings</h3>
              {shown.map((entry, index) => {
                const player = findPlayer(entry.player_id);
                if (!player) return null;
                return (
                  <RankRow
                    key={entry.player_id}
                    layoutId={`player-${entry.player_id}`}
                    player={player}
                    rank={index + 1}
                    points={entry.total_points}
                    rankDelta={showNewRanks ? deltas[entry.player_id] : undefined}
                    isTopMover={showNewRanks && entry.player_id === topMoverId}
                  />
                );
              })}
            </motion.div>
          )}

          {phase === 'champion' && champion && championPlayer && (
            <motion.div
              key="champion"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.4 }}
              className="relative flex flex-col items-center gap-8"
            >
              <div className="games-cine-scan" />

              <motion.p
                initial={{ opacity: 0, y: -20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.3, type: 'spring', stiffness: 200, damping: 20 }}
                className="games-tv-name text-2xl text-text-secondary"
              >
                Champion
              </motion.p>

              <motion.div
                initial={{ scale: 0, rotate: -10 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ type: 'spring', stiffness: 150, damping: 15, delay: 0.1 }}
                className="relative"
              >
                <Avatar name={championPlayer.player_name} src={eventPlayerPhoto(championPlayer.avatar)} size={160} ring="mythic" decorative />
                <motion.div
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ type: 'spring', stiffness: 300, damping: 15, delay: 0.6 }}
                  className="games-cine-crown"
                >
                  <Icon name="crown" size={28} />
                </motion.div>
              </motion.div>

              <motion.h1
                initial={{ scale: 2.5, opacity: 0, filter: 'blur(10px)' }}
                animate={{ scale: 1, opacity: 1, filter: 'blur(0px)' }}
                transition={{ type: 'spring', stiffness: 180, damping: 18, delay: 0.4 }}
                className="games-tv-name games-cine-headline text-center text-accent"
              >
                {championPlayer.player_name}
              </motion.h1>

              <motion.p
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.8, duration: 0.6 }}
                className="games-tv-num text-2xl text-text-secondary"
              >
                {draft
                  ? draftRecord(champion)
                  : `${plural(champion.total_points, 'point')} · ${plural(champion.wins, 'win')} · ${plural(champion.kills, 'knockout')}`}
              </motion.p>
            </motion.div>
          )}

          {phase === 'podium' && (
            <motion.div
              key="podium"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.4 }}
              className="flex flex-col items-center gap-10"
            >
              <h3 className="games-tv-name text-3xl">Final results</h3>

              <div className="flex items-end justify-center gap-6">
                {steps.map(({ entry, rank, delay, height }) => {
                  const player = entry ? findPlayer(entry.player_id) : undefined;
                  if (!entry || !player) return null;
                  return <PodiumSlot key={rank} player={player} standing={entry} rank={rank} delay={delay} height={height} draft={draft} />;
                })}
              </div>
            </motion.div>
          )}

          {phase === 'done' && (
            <motion.div
              key="done"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ type: 'spring', stiffness: 300, damping: 25 }}
              className="flex flex-col items-center gap-8"
            >
              <div className="games-cine-pill games-cine-pill--final">
                <span className="games-tv-name text-2xl">{event.name} complete</span>
              </div>

              <RoundProgressDots totalRounds={event.round_count} currentRound={event.round_count} completedRounds={event.round_count} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </LayoutGroup>
  );
}

const PLACES = ['1st', '2nd', '3rd'];
const RINGS = ['mythic', 'rare', 'uncommon'] as const;

interface PodiumSlotProps {
  player: EventPlayer;
  standing: StandingsEntry;
  rank: number;
  delay: number;
  /** How tall the block under the player grows, in px. */
  height: number;
  draft: boolean;
}

/** One step of the podium: the face, the name, the figure, and the block that rises under them. */
function PodiumSlot({ player, standing, rank, delay, height, draft }: PodiumSlotProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 60 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 200, damping: 20, delay }}
      className="flex flex-col items-center gap-4"
    >
      <Avatar name={player.player_name} src={eventPlayerPhoto(player.avatar)} size={rank === 1 ? 96 : 64} ring={RINGS[rank - 1]} decorative />

      <span className={`games-tv-name max-w-[160px] truncate text-center ${rank === 1 ? 'text-2xl' : 'text-lg'} ${rankColor(rank)}`}>{player.player_name}</span>

      <span className="games-tv-num text-sm font-semibold text-text-secondary">{draft ? draftRecord(standing) : plural(standing.total_points, 'point')}</span>

      <motion.div
        initial={{ height: 0 }}
        animate={{ height }}
        transition={{ type: 'spring', stiffness: 150, damping: 20, delay: delay + 0.2 }}
        className={`games-cine-plinth games-cine-plinth--${rank}`}
      >
        <span className={`games-tv-num text-3xl ${rankColor(rank)}`}>{PLACES[rank - 1]}</span>
      </motion.div>
    </motion.div>
  );
}
