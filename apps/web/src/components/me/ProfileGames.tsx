import { playerGames, shortDate, toLocalDateString, type ProfileGame } from '@podpal/core';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { usePod } from '../../contexts/PodContext';
import { routes } from '../../routes';
import { matchApi } from '../../services/api';
import { podKey } from '../../services/queryCache';
import { ArtThumb, Button, EloDelta, EmptyState, Group, LoadFailed, Loading, Row } from '../../ui';

interface ProfileGamesProps {
  playerId: string;
}

/** A player's recent games: the deck they played, how it went, the day and what it did to their Elo. */
export function ProfileGames({ playerId }: ProfileGamesProps) {
  const { currentPod } = usePod();
  const query = useQuery({ queryKey: podKey(currentPod?.id, 'matches', 'recent-50'), queryFn: () => matchApi.getAll() });
  const matches = query.data;
  const games = useMemo<ProfileGame[] | null>(() => {
    if (matches) return playerGames(matches, playerId);
    return query.isError && !query.isFetching ? [] : null;
  }, [matches, playerId, query.isError, query.isFetching]);
  const failed = query.isError;
  const retry = () => void query.refetch();

  if (games == null) {
    return (
      <Loading className="min-h-0 py-10" />
    );
  }

  if (games.length === 0 && failed) return <LoadFailed onRetry={retry} />;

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
