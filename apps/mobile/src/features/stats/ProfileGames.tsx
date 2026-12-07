import { matchesGetAllMatchesOptions } from '@podpal/api-client/query';
import { playerGames, shortDate, toLocalDateString } from '@podpal/core';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { View } from 'react-native';

import { ListLoading, LoadFailed } from '@/features/stats/LoadFailed';
import { makeStyles } from '@/theme';
import { ArtThumb, Button, EloDelta, EmptyState, Group, Row, Text } from '@/ui';

/** A player's recent games: the deck they played, how it went, the day and what it did to their Elo. */
export function ProfileGames({ playerId }: { playerId: string }) {
  const styles = useStyles();
  const matches = useQuery(matchesGetAllMatchesOptions());
  const games = useMemo(() => playerGames(matches.data, playerId), [matches.data, playerId]);

  if (matches.isPending) return <ListLoading />;
  if (games.length === 0 && matches.isError) return <LoadFailed onRetry={() => void matches.refetch()} />;

  if (games.length === 0) {
    return (
      <EmptyState icon="d20" title="No games yet">
        <Button size="s" href={{ pathname: '/tracker', params: { mode: 'new' } }}>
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
            <View style={styles.trail}>
              <Text variant="label" color="textSecondary">
                {shortDate(game.date, today)}
              </Text>
              {game.eloChange != null && (
                <View style={styles.elo}>
                  <EloDelta value={Math.round(game.eloChange)} />
                  <Text variant="caption" color="textSecondary">
                    Elo
                  </Text>
                </View>
              )}
            </View>
          }
          href={game.id ? { pathname: '/games/[matchId]', params: { matchId: game.id } } : undefined}
        />
      ))}
      <Row plain title="All games" chevron href="/games" />
    </Group>
  );
}

const useStyles = makeStyles(({ space }) => ({
  trail: { alignItems: 'flex-end' },
  elo: { flexDirection: 'row', alignItems: 'baseline', gap: space[1], marginTop: 2 },
}));
