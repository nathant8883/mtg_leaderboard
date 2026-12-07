import { eventCardArt, eventChampion, eventDateBlock, eventIsLive, eventPlayerPhoto } from '@podpal/core';
import { Link } from 'react-router-dom';

import { routes } from '../../routes';
import type { TournamentEvent } from '../../services/api';
import { AvatarStack, Icon } from '../../ui';
import { EventArt } from './EventArt';

export interface EventCardProps {
  event: TournamentEvent;
  /** The signed-in player, for the accent ring on their own face. */
  myId?: string | null;
  /**
   * Art for a player who has not played a deck in the event yet: one of their own decks, so an
   * event that has not started still has a face.
   */
  fallbackArt?: (playerId: string) => string | null | undefined;
  /** The home strip's shorter picture. */
  compact?: boolean;
}

/**
 * An event as a card: a mosaic of its decks (the champion's deck once it is over, or the picture
 * its organiser gave it), the date, the name, and who is in it. A running event carries the live
 * mark; a finished one names its champion.
 */
export function EventCard({ event, myId, fallbackArt, compact }: EventCardProps) {
  const art = eventCardArt(event, fallbackArt);
  const date = eventDateBlock(event.event_date);
  const champion = eventChampion(event);
  const live = eventIsLive(event);

  return (
    <Link to={routes.event(event.id)} className={compact ? 'games-event games-event--compact' : 'games-event'}>
      {art.kind === 'mosaic' ? (
        <span className={event.status === 'cancelled' ? 'games-event__mosaic games-event__mosaic--off' : 'games-event__mosaic'} aria-hidden="true">
          {art.rows.map((row, index) => (
            <span key={index} className="games-event__mosaic-row">
              {row.map((src) => (
                <span key={src} className="games-event__tile">
                  <EventArt src={src} />
                </span>
              ))}
            </span>
          ))}
        </span>
      ) : (
        <span className="games-event__picture" aria-hidden="true">
          <EventArt src={art.src} />
        </span>
      )}

      <span className="games-event__body">
        {date ? (
          <span className="games-event__date">
            <b>{date.day}</b>
            <span>{date.month}</span>
          </span>
        ) : null}
        <span className="games-event__main">
          <span className="games-event__name">{event.name}</span>
          {champion ? (
            <span className="games-event__champion">
              <Icon name="crown" size={16} title="Champion" />
              {champion.player_name}
            </span>
          ) : event.status === 'cancelled' ? (
            <span className="games-event__state">Cancelled</span>
          ) : (
            <AvatarStack
              className="games-event__faces"
              max={5}
              people={event.players.map((player) => ({
                key: player.player_id,
                name: player.player_name,
                src: eventPlayerPhoto(player.avatar),
                me: player.player_id === myId,
              }))}
            />
          )}
        </span>
        {live ? <span className="games-live-dot" role="img" aria-label="Live" /> : null}
      </span>
    </Link>
  );
}
