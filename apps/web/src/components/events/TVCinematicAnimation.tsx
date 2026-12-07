import { MotionConfig } from 'framer-motion';

import type { StandingsEntry, TournamentEvent } from '../../services/api';
import { CinematicClosing } from './CinematicClosing';
import { CinematicOpening } from './CinematicOpening';
import { CinematicReseed } from './CinematicReseed';

interface TVCinematicAnimationProps {
  event: TournamentEvent;
  animationType: 'shuffle' | 'reseed' | 'closing';
  previousStandings?: StandingsEntry[];
  onComplete: () => void;
}

/**
 * The live view's cinematic for a change in the event: it starts, a round is seeded, it ends.
 * With reduced motion asked for, things fade in place instead of flying.
 */
export function TVCinematicAnimation({ event, animationType, previousStandings, onComplete }: TVCinematicAnimationProps) {
  return (
    <MotionConfig reducedMotion="user">
      {animationType === 'closing' ? (
        <CinematicClosing event={event} previousStandings={previousStandings} onComplete={onComplete} />
      ) : animationType === 'reseed' && previousStandings ? (
        <CinematicReseed event={event} previousStandings={previousStandings} onComplete={onComplete} />
      ) : (
        <CinematicOpening event={event} onComplete={onComplete} />
      )}
    </MotionConfig>
  );
}
