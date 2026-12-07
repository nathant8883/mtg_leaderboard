import { eventPodName, eventPodSeats, initial, type EventPodSeat } from '@podpal/core';
import { Link } from 'react-router-dom';

import { routes } from '../../routes';
import type { EventRound, PodAssignment, TournamentEvent } from '../../services/api';
import { Icon } from '../../ui';
import { EventArt } from './EventArt';

/** One player's tile in a pod: their deck's art, the crown if they won, their name. */
function SeatTile({ seat }: { seat: EventPodSeat }) {
  return (
    <span className={seat.beaten ? 'games-seat games-seat--beaten' : 'games-seat'} data-theme="night">
      {seat.art ? <EventArt src={seat.art} /> : null}
      {!seat.art ? (
        <span className="games-seat__initial" aria-hidden="true">
          {initial(seat.player_name)}
        </span>
      ) : null}
      {seat.winner ? <Icon name="crown" size={14} className="games-seat__crown" title="Winner" /> : null}
      <span className="games-seat__name">{seat.player_name}</span>
    </span>
  );
}

interface PodTileProps {
  event: TournamentEvent;
  round: EventRound;
  pod: PodAssignment;
}

/** A pod as a block of art tiles, one per player. A finished pod opens its game. */
function PodTile({ event, round, pod }: PodTileProps) {
  const seats = eventPodSeats(event, round, pod);
  const name = eventPodName(event, pod.pod_index);
  // Only a running event has a pod being played: one cancelled mid-game keeps the pod's last state
  const live = event.status === 'active' && pod.match_status === 'in_progress';
  const tiles = (
    <>
      {seats.map((seat) => (
        <SeatTile key={seat.player_id} seat={seat} />
      ))}
      {live ? <span className="games-live-dot games-pod__live" role="img" aria-label="Live" data-theme="night" /> : null}
    </>
  );
  const className = seats.length <= 2 ? 'games-pod games-pod--pair' : 'games-pod';

  if (pod.match_status === 'completed' && pod.match_id) {
    return (
      <Link to={routes.match(pod.match_id)} className={className} aria-label={name}>
        {tiles}
      </Link>
    );
  }
  return (
    <div className={className} role="group" aria-label={name}>
      {tiles}
    </div>
  );
}

/** A round's pods, two to a row; a round with one pod lays its players out in a single line. */
export function EventPods({ event, round }: { event: TournamentEvent; round: EventRound }) {
  return (
    <div className={round.pods.length === 1 ? 'games-pods games-pods--one' : 'games-pods'}>
      {round.pods.map((pod) => (
        <PodTile key={pod.pod_index} event={event} round={round} pod={pod} />
      ))}
    </div>
  );
}
