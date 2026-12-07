import { AnimatePresence, LayoutGroup, motion } from 'framer-motion';
import { useEffect, useMemo, useRef, useState } from 'react';

import type { StandingsEntry, TournamentEvent } from '../../services/api';
import { Icon } from '../../ui';
import { RankRow, RoundProgressDots } from './CinematicParts';
import { InterstitialPhase, PodsPhase, SettledPhase } from './CinematicPhases';
import { byPoints, rankMoves } from './ranks';

type ReseedPhase = 'round-complete' | 'rank-shift' | 'reseeding' | 'fly-to-pods' | 'settled';

interface CinematicReseedProps {
  event: TournamentEvent;
  /** The standings as they stood before the round that just ended. */
  previousStandings: StandingsEntry[];
  onComplete: () => void;
}

/** A round ends: the standings shift, the pods are drawn again, and the next round is ready. */
export function CinematicReseed({ event, previousStandings, onComplete }: CinematicReseedProps) {
  const [phase, setPhase] = useState<ReseedPhase>('round-complete');
  const [showNewRanks, setShowNewRanks] = useState(false);
  // The live view re-renders on every poll: the timers must not start again when it does
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const pods = event.rounds.find((round) => round.round_number === event.current_round)?.pods ?? [];
  const newStandings = useMemo(() => byPoints(event.standings), [event.standings]);
  const oldStandings = useMemo(() => byPoints(previousStandings), [previousStandings]);
  const { deltas, topMoverId } = useMemo(() => rankMoves(oldStandings, newStandings), [oldStandings, newStandings]);

  useEffect(() => {
    const timers = [
      setTimeout(() => setPhase('rank-shift'), 4000),
      // The old order holds for a moment before the rows move
      setTimeout(() => setShowNewRanks(true), 5600),
      setTimeout(() => setPhase('reseeding'), 10000),
      setTimeout(() => setPhase('fly-to-pods'), 15000),
      setTimeout(() => setPhase('settled'), 20000),
      setTimeout(() => onCompleteRef.current(), 23000),
    ];
    return () => timers.forEach(clearTimeout);
  }, []);

  const shown = showNewRanks ? newStandings : oldStandings;
  const seedOf = (playerId: string) => {
    const index = newStandings.findIndex((entry) => entry.player_id === playerId);
    return index >= 0 ? index + 1 : undefined;
  };
  const pointsOf = (playerId: string) => newStandings.find((entry) => entry.player_id === playerId)?.total_points;

  return (
    <LayoutGroup>
      <div className="relative flex min-h-[60vh] w-full flex-col items-center justify-center overflow-hidden">
        <div className="absolute right-8 top-6 z-20">
          <RoundProgressDots totalRounds={event.round_count} currentRound={event.current_round} completedRounds={event.current_round - 1} />
        </div>

        <AnimatePresence mode="wait">
          {phase === 'round-complete' && (
            <motion.div
              key="round-complete"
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
                className="games-cine-badge games-cine-badge--gain size-20"
              >
                <Icon name="check" size={40} />
              </motion.div>
              <h2 className="games-tv-name text-5xl">Round {event.current_round - 1} complete</h2>
            </motion.div>
          )}

          {phase === 'rank-shift' && (
            <motion.div
              key="rank-shift"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.3 }}
              className="flex w-full max-w-4xl flex-col items-center gap-3 px-8"
            >
              <h3 className="games-tv-name mb-6 text-4xl text-accent">Standings</h3>
              {shown.map((entry, index) => {
                const player = event.players.find((candidate) => candidate.player_id === entry.player_id);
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

          {phase === 'reseeding' && <InterstitialPhase key="reseeding" text="Reseeding" players={event.players} />}

          {phase === 'fly-to-pods' && <PodsPhase key="fly-to-pods" event={event} pods={pods} seedOf={seedOf} pointsOf={pointsOf} />}

          {phase === 'settled' && (
            <SettledPhase key="settled" roundNumber={event.current_round} totalRounds={event.round_count} completedRounds={event.current_round - 1} />
          )}
        </AnimatePresence>
      </div>
    </LayoutGroup>
  );
}
