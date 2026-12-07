import { playersGetAllPlayersOptions, podDynamicsGetHeadToHeadMatchupsOptions } from '@podpal/api-client/query';
import { rivals, type MatchupsInput } from '@podpal/core';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { View } from 'react-native';

import { ListLoading, LoadFailed } from '@/features/stats/LoadFailed';
import { useSeason } from '@/features/stats/season';
import { makeStyles } from '@/theme';
import { avatarSrc, Button, EmptyState, HeadToHead } from '@/ui';

interface ProfileRivalsProps {
  playerId: string;
  playerName: string;
  playerPhoto: readonly string[];
}

/** A player against everyone they have shared a table with: one head-to-head bar each. */
export function ProfileRivals({ playerId, playerName, playerPhoto }: ProfileRivalsProps) {
  const styles = useStyles();
  const { seasonParam } = useSeason();
  const matchups = useQuery(podDynamicsGetHeadToHeadMatchupsOptions({ query: { season: seasonParam } }));
  // The matchups carry names only: photos come from the pod's players
  const players = useQuery(playersGetAllPlayersOptions());

  const list = useMemo(() => rivals(matchups.data as MatchupsInput | undefined, playerId), [matchups.data, playerId]);
  const faces = useMemo(() => {
    const photos: Record<string, readonly string[]> = {};
    for (const player of players.data ?? []) {
      if (player.id) photos[player.id] = avatarSrc(player.custom_avatar, player.picture);
    }
    return photos;
  }, [players.data]);

  if (matchups.isPending) return <ListLoading />;
  if (list.length === 0 && matchups.isError) return <LoadFailed onRetry={() => void matchups.refetch()} />;

  if (list.length === 0) {
    return (
      <EmptyState icon="swords" title="No rivals yet">
        <Button size="s" href={{ pathname: '/tracker', params: { mode: 'new' } }}>
          New game
        </Button>
      </EmptyState>
    );
  }

  return (
    <View style={styles.list}>
      {list.map((rival) => (
        <HeadToHead
          key={rival.id}
          left={{ name: playerName, src: playerPhoto, me: true, wins: rival.mine }}
          right={{ name: rival.name, src: faces[rival.id], wins: rival.theirs }}
          href={{ pathname: '/players/[playerId]', params: { playerId: rival.id } }}
        />
      ))}
    </View>
  );
}

const useStyles = makeStyles(({ space }) => ({
  list: { gap: space[2] },
}));
