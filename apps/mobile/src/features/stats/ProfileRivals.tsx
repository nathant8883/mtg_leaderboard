import { playersGetAllPlayersOptions, podDynamicsGetHeadToHeadMatchupsOptions } from '@podpal/api-client/query';
import { rivals, type MatchupsInput } from '@podpal/core';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { useSeason } from '@/features/stats/season';
import { avatarSrc, Button, EmptyState, Group, LoadFailed, Loading, RivalRow } from '@/ui';

interface ProfileRivalsProps {
  playerId: string;
  playerName: string;
  playerPhoto: readonly string[];
}

/** A player against everyone they have shared a table with: one head-to-head bar each. */
export function ProfileRivals({ playerId }: ProfileRivalsProps) {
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

  if (matchups.isPending) return <Loading />;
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
    <Group>
      {list.map((rival) => (
        <RivalRow
          key={rival.id}
          name={rival.name}
          src={faces[rival.id]}
          mine={rival.mine}
          theirs={rival.theirs}
          games={rival.games}
          href={{ pathname: '/players/[playerId]', params: { playerId: rival.id } }}
        />
      ))}
    </Group>
  );
}
