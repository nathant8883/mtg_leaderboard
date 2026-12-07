import { eventPlayerPhoto, eventPodName } from '@podpal/core';
import { useEffect, useRef, useState, type CSSProperties } from 'react';

import type { EventPlayer, TournamentEvent } from '../../services/api';
import { Avatar } from '../../ui';

type AnimationPhase = 'shuffle' | 'resolve' | 'reveal' | 'done';

interface ShuffleAnimationProps {
  event: TournamentEvent;
  onComplete: () => void;
}

/** Each tile bounces to its own beat. */
function shuffleStyle(index: number): CSSProperties {
  return {
    animationDuration: `${0.5 + (index % 3) * 0.15}s`,
    animationDelay: `${(index * 0.12) % 0.8}s`,
  };
}

const TITLES: Record<AnimationPhase, string> = {
  shuffle: 'Shuffling players',
  resolve: 'Forming pods',
  reveal: 'Pods assigned',
  done: 'Pods assigned',
};

/** Over the organiser's screen as an event starts: the players shuffle, then fall into round one's pods. */
export function ShuffleAnimation({ event, onComplete }: ShuffleAnimationProps) {
  const [phase, setPhase] = useState<AnimationPhase>('shuffle');
  // The page re-renders while this plays; the timers must not start again when it does
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const pods = event.rounds.find((round) => round.round_number === 1)?.pods ?? [];

  useEffect(() => {
    const timers = [
      setTimeout(() => setPhase('resolve'), 1500),
      setTimeout(() => setPhase('reveal'), 3000),
      setTimeout(() => {
        setPhase('done');
        onCompleteRef.current();
      }, 4000),
    ];
    return () => timers.forEach(clearTimeout);
  }, []);

  const playerCount = event.players.length;
  const columns = playerCount <= 4 ? 2 : playerCount <= 9 ? 3 : 4;
  const revealed = phase === 'reveal' || phase === 'done';

  return (
    <div className="games-shuffle" role="status" aria-live="polite">
      <h2 className={phase === 'shuffle' ? 'games-shuffle__title games-shuffle__title--pulse' : 'games-shuffle__title'}>{TITLES[phase]}</h2>

      <div className="games-shuffle__stage">
        {phase === 'shuffle' ? (
          <div className="games-shuffle__grid" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
            {event.players.map((player, index) => (
              <div key={player.player_id} className="games-shuffle__bounce" style={shuffleStyle(index)}>
                <PlayerTile player={player} />
              </div>
            ))}
          </div>
        ) : (
          <div className="games-shuffle__pods">
            {pods.map((pod, podIndex) => (
              <div
                key={pod.pod_index}
                className={revealed ? 'games-shuffle__pod games-shuffle__pod--in' : 'games-shuffle__pod'}
                style={{ animationDelay: `${podIndex * 150}ms` }}
              >
                <span className="games-shuffle__pod-name">{eventPodName(event, pod.pod_index)}</span>
                <div className="games-shuffle__seats">
                  {pod.player_ids.map((playerId, seatIndex) => {
                    const player = event.players.find((candidate) => candidate.player_id === playerId);
                    if (!player) return null;
                    return (
                      <div key={playerId} className="games-shuffle__seat" style={{ transitionDelay: `${seatIndex * 80}ms` }}>
                        <PlayerTile player={player} />
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function PlayerTile({ player }: { player: EventPlayer }) {
  return (
    <div className="games-shuffle__player">
      <Avatar name={player.player_name} src={eventPlayerPhoto(player.avatar)} size={48} decorative />
      <span className="games-shuffle__name">{player.player_name}</span>
    </div>
  );
}
