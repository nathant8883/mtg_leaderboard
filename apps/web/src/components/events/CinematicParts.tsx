import { eventPlayerPhoto } from '@podpal/core';
import { AnimatePresence, motion } from 'framer-motion';

import type { EventPlayer } from '../../services/api';
import { Avatar, Icon } from '../../ui';
import { plural, rankColor } from './ranks';

/*
 * The pieces the live view's cinematics share: the opening, the reseed between rounds and the
 * closing. Their styles are the games-cine- and games-tv- classes in styles/games.css.
 */

interface RoundProgressDotsProps {
  totalRounds: number;
  currentRound: number;
  completedRounds: number;
}

/** The event's rounds as a row of dots: done, being played, still to come. */
export function RoundProgressDots({ totalRounds, currentRound, completedRounds }: RoundProgressDotsProps) {
  return (
    <div className="flex items-center gap-2" role="img" aria-label={`Round ${currentRound} of ${totalRounds}`}>
      {Array.from({ length: totalRounds }, (_, index) => {
        const round = index + 1;
        const state = round <= completedRounds ? 'bg-signal-gain' : round === currentRound ? 'bg-accent games-cine-dot--current' : 'bg-line-strong';
        return <div key={index} className={`size-2.5 rounded-full ${state}`} />;
      })}
    </div>
  );
}

/** Everyone in the event on a ring that turns while the pods are drawn. */
export function OrbitRing({ players, size = 200 }: { players: EventPlayer[]; size?: number }) {
  const radius = size / 2 - 20; // room for the faces at the edge

  return (
    <div className="games-cine-orbit" style={{ width: size, height: size }}>
      {players.map((player, index) => {
        const angle = (index / players.length) * 2 * Math.PI - Math.PI / 2;
        const x = Math.cos(angle) * radius;
        const y = Math.sin(angle) * radius;
        return (
          <div key={player.player_id} className="games-cine-orbit__seat" style={{ transform: `translate(${x}px, ${y}px) translate(-50%, -50%)` }}>
            <Avatar name={player.player_name} src={eventPlayerPhoto(player.avatar)} size={32} decorative />
          </div>
        );
      })}
    </div>
  );
}

interface CinematicPlayerTileProps {
  player: EventPlayer;
  /** Their place in the standings as the round is seeded. */
  seed?: number;
  points?: number;
  /** Shared with the same player's tile in the next phase, so it flies there. */
  layoutId?: string;
}

const tileSpring = { type: 'spring' as const, stiffness: 300, damping: 30 };

/** A player as a face and a name, with their seed on the face and their points under the name. */
export function CinematicPlayerTile({ player, seed, points, layoutId }: CinematicPlayerTileProps) {
  return (
    <motion.div layoutId={layoutId} transition={tileSpring} className="flex flex-col items-center gap-2">
      <div className="relative">
        <Avatar name={player.player_name} src={eventPlayerPhoto(player.avatar)} size={72} decorative />
        {seed !== undefined && (
          <span className="games-cine-seed" aria-label={`Seed ${seed}`}>
            {seed}
          </span>
        )}
      </div>

      <span className="games-tv-name max-w-[90px] truncate text-center text-sm">{player.player_name}</span>

      {points !== undefined && (
        <span className="games-tv-chip games-tv-chip--accent">{plural(points, 'point')}</span>
      )}
    </motion.div>
  );
}

interface RankRowProps {
  player: EventPlayer;
  rank: number;
  points: number;
  /** Places moved since the standings before: up is positive. */
  rankDelta?: number;
  layoutId: string;
  /** The player who moved the most: their row is picked out. */
  isTopMover?: boolean;
}

const rowSpring = { type: 'spring' as const, stiffness: 200, damping: 25 };

/** A standings row that slides to its new place when the order changes. */
export function RankRow({ player, rank, points, rankDelta, layoutId, isTopMover = false }: RankRowProps) {
  return (
    <motion.div
      layoutId={layoutId}
      transition={rowSpring}
      className={`flex w-full items-center gap-5 rounded-md px-6 py-4 ${isTopMover ? 'games-cine-row--mover' : 'bg-bg-surface'}`}
    >
      <span className={`games-tv-num w-12 shrink-0 text-center text-3xl ${rankColor(rank)}`}>{rank}</span>

      <Avatar name={player.player_name} src={eventPlayerPhoto(player.avatar)} size={56} decorative />

      <span className="games-tv-name flex-1 truncate text-2xl">{player.player_name}</span>

      <AnimatePresence>
        {rankDelta !== undefined && rankDelta !== 0 && (
          <motion.span
            initial={{ opacity: 0, scale: 0.5 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.5 }}
            transition={{ delay: 0.8, duration: 0.3 }}
            className={`games-tv-num flex items-center gap-1 text-lg ${rankDelta > 0 ? 'text-signal-gain' : 'text-signal-loss'}`}
            aria-label={rankDelta > 0 ? `Up ${rankDelta}` : `Down ${Math.abs(rankDelta)}`}
          >
            <Icon name="arrow" size={18} className={rankDelta > 0 ? '-rotate-90' : 'rotate-90'} />
            {Math.abs(rankDelta)}
          </motion.span>
        )}
      </AnimatePresence>

      <span className="games-tv-num text-xl text-accent">
        {points} <span className="type-label text-text-secondary">{points === 1 ? 'point' : 'points'}</span>
      </span>
    </motion.div>
  );
}
