import { rivals, type Rival } from '@podpal/core';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { usePod } from '../../contexts/PodContext';
import { useSeason } from '../../contexts/SeasonContext';
import { usePodPlayers } from '../../hooks/usePodData';
import { routes } from '../../routes';
import { podDynamicsApi } from '../../services/api';
import { podKey } from '../../services/queryCache';
import { avatarSrc, Button, EmptyState, Group, LoadFailed, Loading, RivalRow } from '../../ui';

interface ProfileRivalsProps {
  playerId: string;
  playerName: string;
  playerPhoto: string | null;
}

/** A player against everyone they have shared a table with: one row each, with the record. */
export function ProfileRivals({ playerId }: ProfileRivalsProps) {
  const { selected: season } = useSeason();
  const { currentPod } = usePod();
  const podId = currentPod?.id;
  const query = useQuery({ queryKey: podKey(podId, 'matchups', season), queryFn: () => podDynamicsApi.getMatchups(season) });
  const matchups = query.data;
  const list = useMemo<Rival[] | null>(() => {
    if (matchups) return rivals(matchups, playerId);
    return query.isError && !query.isFetching ? [] : null;
  }, [matchups, playerId, query.isError, query.isFetching]);
  const failed = query.isError;
  const retry = () => void query.refetch();

  // The matchups carry names only: photos come from the pod's players
  const players = usePodPlayers(podId).data;
  const faces = useMemo(() => {
    const photos: Record<string, string | null> = {};
    for (const player of players ?? []) {
      if (player.id) photos[player.id] = avatarSrc(player.custom_avatar, player.picture);
    }
    return photos;
  }, [players]);

  if (list == null) {
    return (
      <Loading className="min-h-0 py-10" />
    );
  }

  if (list.length === 0 && failed) return <LoadFailed onRetry={retry} />;

  if (list.length === 0) {
    return (
      <EmptyState icon="swords" title="No rivals yet">
        <Button size="s" to={routes.matchTracker()}>
          New game
        </Button>
      </EmptyState>
    );
  }

  return (
    <Group>
      {list.map((rival) => (
        <RivalRow key={rival.id} name={rival.name} src={faces[rival.id]} mine={rival.mine} theirs={rival.theirs} games={rival.games} to={routes.player(rival.id)} />
      ))}
    </Group>
  );
}
