import { eventPodName } from '@podpal/core';
import { motion } from 'framer-motion';

import type { EventPlayer, PodAssignment, TournamentEvent } from '../../services/api';
import { CinematicPlayerTile, OrbitRing, RoundProgressDots } from './CinematicParts';

/** The beat between the standings and the new pods: the words, and everyone on a turning ring. */
export function InterstitialPhase({ text, players }: { text: string; players: EventPlayer[] }) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3 }}
      className="relative flex flex-col items-center justify-center gap-10"
    >
      <div className="games-cine-scan" />

      <h2 className="games-tv-name games-cine-glitch games-cine-headline" data-text={text}>
        {text}
      </h2>

      <OrbitRing players={players} size={240} />
    </motion.div>
  );
}

interface SettledPhaseProps {
  roundNumber: number;
  totalRounds: number;
  completedRounds: number;
}

/** Where a cinematic comes to rest: the round is ready to play. */
export function SettledPhase({ roundNumber, totalRounds, completedRounds }: SettledPhaseProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 300, damping: 25 }}
      className="flex flex-col items-center justify-center gap-8"
    >
      <div className="games-cine-pill games-cine-pill--ready">
        <span className="games-tv-name text-2xl">Round {roundNumber} ready</span>
      </div>

      <RoundProgressDots totalRounds={totalRounds} currentRound={roundNumber} completedRounds={completedRounds} />
    </motion.div>
  );
}

interface PodsPhaseProps {
  event: TournamentEvent;
  pods: PodAssignment[];
  /** Each player's place in the standings the round was seeded from. */
  seedOf?: (playerId: string) => number | undefined;
  pointsOf?: (playerId: string) => number | undefined;
}

/** The round's pods, each player's tile flying in from where the last phase left it. */
export function PodsPhase({ event, pods, seedOf, pointsOf }: PodsPhaseProps) {
  const columns = pods.length === 1 ? 'grid-cols-1' : pods.length === 2 ? 'grid-cols-2' : 'grid-cols-3';
  const draft = event.event_type === 'draft';

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3 }}
      className={`grid ${columns} w-full max-w-5xl gap-8 px-6`}
    >
      {pods.map((pod, podIndex) => (
        <motion.div
          key={pod.pod_index}
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: podIndex * 0.15, type: 'spring', stiffness: 200, damping: 20 }}
          className="games-cine-pod rounded-md bg-bg-surface p-6"
        >
          <div className="type-label mb-4 text-accent">{eventPodName(event, pod.pod_index)}</div>

          <div className="flex flex-col gap-4">
            {pod.player_ids.map((playerId, seat) => {
              const player = event.players.find((candidate) => candidate.player_id === playerId);
              if (!player) return null;
              return (
                <div key={playerId}>
                  {draft && seat === 1 && <div className="games-tv-name my-2 text-center text-2xl text-text-tertiary">vs</div>}
                  <CinematicPlayerTile player={player} layoutId={`player-${playerId}`} seed={seedOf?.(playerId)} points={pointsOf?.(playerId)} />
                </div>
              );
            })}
          </div>
        </motion.div>
      ))}
    </motion.div>
  );
}
