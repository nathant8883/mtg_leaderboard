import { homeKnockoutsWord, homeLastGame } from '@podpal/core';
import { Link } from 'react-router-dom';

import { routes } from '../../routes';
import { ArtThumb, EloDelta, Icon, IconFigures, Section, type IconFigure } from '../../ui';
import type { HomeGame } from './useHomeData';

export interface LastGameProps {
  game: HomeGame;
  className?: string;
}

/**
 * The last game: the art of the decks that played with the winner widest, crowned and with
 * their Elo change; under it how long it ran, its knockouts and how long ago it was.
 */
export function LastGame({ game, className }: LastGameProps) {
  const last = homeLastGame(game);
  if (!last) return null;
  const to = last.id ? routes.match(last.id) : undefined;

  const figures: IconFigure[] = [];
  if (last.length) figures.push({ key: 'length', value: last.length });
  if (last.knockouts != null) figures.push({ key: 'knockouts', value: last.knockouts, word: homeKnockoutsWord(last.knockouts) });

  const card = (
    <>
      {/* Names sit on the art: light in both themes */}
      <div className="home-last__strip" data-theme="night">
        {last.winner ? (
          <div className={`home-last__seat home-last__seat--win${last.change != null ? ' home-last__seat--rated' : ''}`}>
            <ArtThumb src={last.winner.commander_image_url} className="home-last__art size-full rounded-none" />
            <Icon name="crown" size={20} className="home-last__crown" title="Winner" />
            <span className="home-last__name">{last.winner.player_name}</span>
            {last.change != null ? (
              <span className="home-last__delta">
                <EloDelta value={last.change} className="[font:inherit]" />
                <span className="sr-only"> Elo</span>
              </span>
            ) : null}
          </div>
        ) : null}
        {last.others.map((seat) => (
          <div key={`${seat.player_id}-${seat.deck_id}`} className="home-last__seat">
            <ArtThumb src={seat.commander_image_url} className="home-last__art size-full rounded-none" />
            <span className="home-last__name">{seat.player_name}</span>
          </div>
        ))}
      </div>
      <div className="home-last__foot">
        <IconFigures size="s" items={figures} />
        {last.ago ? (
          <span className="home-last__ago">
            {last.ago}
            {last.ago === 'today' ? null : <span className="sr-only"> ago</span>}
          </span>
        ) : null}
      </div>
    </>
  );

  return (
    <Section className={className} title="Last game" link={to ? { to, ariaLabel: 'Last game' } : undefined}>
      {to ? (
        <Link to={to} className="home-last">
          {card}
        </Link>
      ) : (
        <div className="home-last">{card}</div>
      )}
    </Section>
  );
}
