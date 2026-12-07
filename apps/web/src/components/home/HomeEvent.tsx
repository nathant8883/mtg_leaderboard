import { homeDateBlock, homeEventArt, homeEventChampion, homeFace, pickHomeEvent, type HomeStanding } from '@podpal/core';
import { Link } from 'react-router-dom';

import { routes } from '../../routes';
import type { DeckLeaderboardEntry, TournamentEvent } from '../../services/api';
import { ArtThumb, AvatarStack, Icon, Section } from '../../ui';

/** How many faces the card shows before it counts the rest. */
const FACES = 5;

export interface HomeEventProps {
  events: readonly TournamentEvent[];
  /** The deck leaderboard: an event that has not started borrows its players' best decks for art. */
  decks: readonly DeckLeaderboardEntry[];
  /** The player leaderboard, for the faces' photos. */
  standings: readonly HomeStanding[];
  meId?: string | null;
  className?: string;
}

/**
 * Events: the live event, or the next one, as a card (art, date block, name, faces), and the
 * way to events. A pod whose events are all finished shows the last one with its champion.
 * Nothing when the pod has no events.
 */
export function HomeEvent({ events, decks, standings, meId, className }: HomeEventProps) {
  const picked = pickHomeEvent(events);
  if (!picked) return null;
  const { event, state } = picked;

  const art = event.custom_image ? [event.custom_image] : homeEventArt(event, decks);
  const date = homeDateBlock(event.event_date);
  const champion = homeEventChampion(event);
  const photos = new Map(standings.map((entry) => [entry.player_id, homeFace(entry)]));
  const people = event.players.map((player) => ({
    key: player.player_id,
    name: player.player_name,
    src: photos.get(player.player_id),
    me: player.player_id === meId,
  }));

  return (
    <Section className={className} title="Events" link={{ to: routes.events(), ariaLabel: 'Events' }}>
      <Link to={routes.event(event.id)} className="home-event">
        {art.length > 0 ? (
          <div className="home-event__mosaic">
            {art.map((url) => (
              <span key={url} className="home-event__tile">
                <ArtThumb src={url} className="absolute inset-0 size-full rounded-none" />
              </span>
            ))}
          </div>
        ) : null}
        <div className="home-event__body">
          {date ? (
            <div className="home-event__date">
              <span className="home-event__day">{date.day}</span>
              <span className="home-event__month">{date.month}</span>
            </div>
          ) : null}
          <div className="home-event__main">
            <h3 className="home-event__name">{event.name}</h3>
            <div className="home-event__under">
              {state === 'last' && champion ? (
                <>
                  <Icon name="crown" size={16} className="home-event__crown" title="Champion" />
                  {champion}
                </>
              ) : (
                <AvatarStack people={people} max={FACES} />
              )}
            </div>
          </div>
          {state === 'live' ? (
            <span className="home-event__live" role="img" aria-label="Live" />
          ) : (
            <Icon name="next" size={18} className="home-event__next" />
          )}
        </div>
      </Link>
    </Section>
  );
}
