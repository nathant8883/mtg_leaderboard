import { homeGameRow } from '@podpal/core';
import type { ReactNode } from 'react';

import { routes } from '../../routes';
import { ArtThumb, Group, Icon, Row, Section } from '../../ui';
import type { HomeGame, UnsyncedGame } from './useHomeData';

interface GameLineProps {
  art: string | null | undefined;
  winner: string;
  deck: string | null | undefined;
  /** The first line at the end: the day, or that the game has not synced. */
  day: ReactNode;
  players: number;
  to?: string;
  onClick?: () => void;
}

function GameLine({ art, winner, deck, day, players, to, onClick }: GameLineProps) {
  return (
    <Row
      className="min-h-14"
      leading={<ArtThumb src={art} />}
      title={
        <>
          <Icon name="crown" size={14} className="home-game__crown" title="Winner" />
          {winner}
        </>
      }
      sub={deck}
      trailing={
        <span className="home-game__trail">
          {day}
          <span className="home-game__count">
            <Icon name="users" size={12} />
            {players}
            <span className="sr-only"> players</span>
          </span>
        </span>
      }
      to={to}
      onClick={onClick}
    />
  );
}

export interface HomeGamesProps {
  /** The games for the rows, newest first. */
  games: readonly HomeGame[];
  /** Games saved on this device that have not reached the server; they lead the list. */
  unsynced: readonly UnsyncedGame[];
  /** Opens the list of games waiting to sync. */
  onUnsynced: () => void;
  /** Deck art by deck id, for unsynced games (the queue keeps names only). */
  artByDeck?: ReadonlyMap<string, string>;
  className?: string;
}

/** Games: one row each, the winner and their deck, the day and how many played; and the way to the list. */
export function HomeGames({ games, unsynced, onUnsynced, artByDeck, className }: HomeGamesProps) {
  if (games.length === 0 && unsynced.length === 0) return null;
  return (
    <Section className={className} title="Games" link={{ to: routes.matches(), ariaLabel: 'Games' }}>
      <Group>
        {unsynced.map((game) => (
          <GameLine
            key={game.id}
            art={artByDeck?.get(game.deckId)}
            winner={game.winner}
            deck={game.deck}
            day={<span className="home-game__day home-game__day--unsynced">Unsynced</span>}
            players={game.players}
            onClick={onUnsynced}
          />
        ))}
        {games.map((game) => {
          const row = homeGameRow(game);
          return (
            <GameLine
              key={row.id ?? `${game.match_date}-${row.winner?.player_id}`}
              art={row.winner?.commander_image_url}
              winner={row.winner?.player_name ?? ''}
              deck={row.winner?.deck_name}
              day={<span className="home-game__day">{row.day}</span>}
              players={row.players}
              to={row.id ? routes.match(row.id) : undefined}
            />
          );
        })}
      </Group>
    </Section>
  );
}
