import { playerGames, shortDate, toLocalDateString, type ProfileGame } from '@podpal/core';
import { useEffect, useState } from 'react';

import { routes } from '../../routes';
import { matchApi } from '../../services/api';
import { ArtThumb, Button, EloDelta, EmptyState, Group, Row } from '../../ui';
import { LoadFailed } from './LoadFailed';

interface ProfileGamesProps {
  playerId: string;
}

/** A player's recent games: the deck they played, how it went, the day and what it did to their Elo. */
export function ProfileGames({ playerId }: ProfileGamesProps) {
  const [games, setGames] = useState<ProfileGame[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let stale = false;
    const load = () =>
      matchApi
        .getAll()
        .then((matches) => {
          if (stale) return;
          setGames(playerGames(matches, playerId));
          setFailed(false);
        })
        .catch((err) => {
          console.error('Error loading games:', err);
          if (stale) return;
          setGames((before) => before ?? []);
          setFailed(true);
        });
    load();
    window.addEventListener('refreshMatches', load);
    window.addEventListener('podSwitched', load);
    return () => {
      stale = true;
      window.removeEventListener('refreshMatches', load);
      window.removeEventListener('podSwitched', load);
    };
  }, [playerId, attempt]);

  if (games == null) {
    return (
      <div className="grid place-items-center py-10">
        <span className="pp-spinner" role="status" aria-label="Loading" />
      </div>
    );
  }

  if (games.length === 0 && failed) return <LoadFailed onRetry={() => setAttempt((count) => count + 1)} />;

  if (games.length === 0) {
    return (
      <EmptyState icon="d20" title="No games yet">
        <Button size="s" to={routes.matchTracker()}>
          New game
        </Button>
      </EmptyState>
    );
  }

  const today = toLocalDateString();

  return (
    <Group>
      {games.map((game, index) => (
        <Row
          key={game.id ?? index}
          card
          leading={<ArtThumb src={game.art} width={64} height={46} />}
          title={game.deckName}
          sub={game.result}
          trailing={
            <span className="flex-none text-right">
              <span className="block type-label text-text-secondary">{shortDate(game.date, today)}</span>
              {game.eloChange != null && (
                <span className="mt-0.5 inline-flex items-baseline gap-1">
                  <EloDelta value={game.eloChange} />
                  <span className="type-caption text-text-secondary">Elo</span>
                </span>
              )}
            </span>
          }
          to={game.id ? routes.match(game.id) : undefined}
        />
      ))}
      <Row plain title="All games" chevron to={routes.matches()} />
    </Group>
  );
}
