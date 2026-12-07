import { AnimatePresence, LayoutGroup, motion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';

import type { TournamentEvent } from '../../services/api';
import { CinematicPlayerTile, RoundProgressDots } from './CinematicParts';
import { InterstitialPhase, PodsPhase, SettledPhase } from './CinematicPhases';
import { plural } from './ranks';

type OpeningPhase = 'intro' | 'roll-call' | 'seeding' | 'fly-to-pods' | 'settled';

interface CinematicOpeningProps {
  event: TournamentEvent;
  onComplete: () => void;
}

/** The event starts: its name, the roll call, the seeding, and round one's pods. */
export function CinematicOpening({ event, onComplete }: CinematicOpeningProps) {
  const [phase, setPhase] = useState<OpeningPhase>('intro');
  // The live view re-renders on every poll: the timers must not start again when it does
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const pods = event.rounds.find((round) => round.round_number === 1)?.pods ?? [];

  useEffect(() => {
    const timers = [
      setTimeout(() => setPhase('roll-call'), 4000),
      setTimeout(() => setPhase('seeding'), 10000),
      setTimeout(() => setPhase('fly-to-pods'), 15000),
      setTimeout(() => setPhase('settled'), 20000),
      setTimeout(() => onCompleteRef.current(), 23000),
    ];
    return () => timers.forEach(clearTimeout);
  }, []);

  const rollCallContainer = {
    hidden: {},
    show: { transition: { staggerChildren: 0.15 } },
  };
  const rollCallItem = {
    hidden: { opacity: 0, scale: 0.5, y: 40 },
    show: { opacity: 1, scale: 1, y: 0, transition: { type: 'spring' as const, stiffness: 300, damping: 20 } },
  };
  const rollCallColumns = event.players.length <= 4 ? 'grid-cols-2' : event.players.length <= 9 ? 'grid-cols-3' : 'grid-cols-4';

  return (
    <LayoutGroup>
      <div className="relative flex min-h-[60vh] w-full flex-col items-center justify-center overflow-hidden">
        <div className="absolute right-8 top-6 z-20">
          <RoundProgressDots totalRounds={event.round_count} currentRound={1} completedRounds={0} />
        </div>

        <AnimatePresence mode="wait">
          {phase === 'intro' && (
            <motion.div
              key="intro"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.4 }}
              className="flex flex-col items-center gap-6"
            >
              <div className="games-cine-scan" />
              <motion.h1
                initial={{ scale: 2.5, opacity: 0, filter: 'blur(10px)' }}
                animate={{ scale: 1, opacity: 1, filter: 'blur(0px)' }}
                transition={{ type: 'spring', stiffness: 200, damping: 20 }}
                className="games-tv-name games-cine-headline text-center"
              >
                {event.name}
              </motion.h1>
              <motion.p
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.5, duration: 0.6 }}
                className="text-2xl text-text-secondary"
              >
                {plural(event.players.length, 'player')} · {plural(event.round_count, 'round')}
              </motion.p>
            </motion.div>
          )}

          {phase === 'roll-call' && (
            <motion.div
              key="roll-call"
              variants={rollCallContainer}
              initial="hidden"
              animate="show"
              exit={{ opacity: 0, transition: { duration: 0.3 } }}
              className={`grid ${rollCallColumns} max-w-5xl gap-8`}
            >
              {event.players.map((player) => (
                <motion.div key={player.player_id} variants={rollCallItem}>
                  <CinematicPlayerTile player={player} layoutId={`player-${player.player_id}`} />
                </motion.div>
              ))}
            </motion.div>
          )}

          {phase === 'seeding' && <InterstitialPhase key="seeding" text="Seeding pods" players={event.players} />}

          {phase === 'fly-to-pods' && <PodsPhase key="fly-to-pods" event={event} pods={pods} />}

          {phase === 'settled' && <SettledPhase key="settled" roundNumber={1} totalRounds={event.round_count} completedRounds={0} />}
        </AnimatePresence>
      </div>
    </LayoutGroup>
  );
}
