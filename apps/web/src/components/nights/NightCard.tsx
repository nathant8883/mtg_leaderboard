import { eventDateBlock, isAhead, nightCardLine, nightFormTimes, nightStrip, nightWhen, RSVP_LABELS, rsvpGroups, showsStory } from '@podpal/core';
import { Link } from 'react-router-dom';

import { routes } from '../../routes';
import type { GameNight } from '../../services/api';
import { AvatarStack, Chip, Icon, LiveDot } from '../../ui';
import { EventArt } from '../events/EventArt';

export interface NightCardProps {
  night: GameNight;
  /** The signed-in player, for the accent ring on their own face. */
  myId?: string | null;
  className?: string;
}

/**
 * A game night as a card: the date, the title, when, and who is going. Once it is over and has
 * games, the winners' strip of art across the top and its winner. The live mark while it is on,
 * otherwise my answer.
 */
export function NightCard({ night, myId, className }: NightCardProps) {
  const date = eventDateBlock(nightFormTimes(night).date);
  const when = nightWhen(night);
  const ahead = isAhead(night);
  const going = rsvpGroups(night.rsvps).going;
  const games = night.game_count;
  const story = showsStory(night) && night.winners.length > 0;
  const winner = nightCardLine(night);

  return (
    <Link to={routes.night(night.id)} className={className ? `games-event ${className}` : 'games-event'}>
      {story ? (
        <span className="nights-strip" aria-hidden="true">
          {nightStrip(night).map((src, index) => (
            <span key={index}>
              <EventArt src={src} />
            </span>
          ))}
        </span>
      ) : null}
      <span className="games-event__body">
        {date ? (
          <span className="games-event__date">
            <b>{date.day}</b>
            <span>{date.month}</span>
          </span>
        ) : null}
        <span className="games-event__main">
          <span className="games-event__name">{night.title}</span>
          {story ? null : <span className="nights-card__when">{ahead ? `${when.day} · ${when.range}` : when.range}</span>}
          {story ? (
            <span className="games-event__champion nights-card__winner">
              {winner.winner ? <Icon name="crown" size={15} title="Winner" /> : null}
              {winner.line}
            </span>
          ) : night.status === 'cancelled' ? (
            <span className="games-event__state">Cancelled</span>
          ) : ahead ? (
            going.length > 0 ? (
              <AvatarStack
                className="games-event__faces"
                max={5}
                people={going.map((rsvp) => ({
                  key: rsvp.player_id ?? rsvp.discord_user_id ?? rsvp.display_name,
                  name: rsvp.display_name,
                  src: rsvp.avatar,
                  me: rsvp.player_id != null && rsvp.player_id === myId,
                }))}
              />
            ) : null
          ) : games > 0 ? (
            <span className="games-event__state">{`${games} game${games === 1 ? '' : 's'}`}</span>
          ) : null}
        </span>
        {night.status === 'live' ? <LiveDot /> : ahead && night.my_rsvp ? <Chip>{RSVP_LABELS[night.my_rsvp]}</Chip> : null}
      </span>
    </Link>
  );
}
