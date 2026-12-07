import { seasonsGetPendingRecapOptions, seasonsMarkRecapSeenMutation } from '@podpal/api-client/query';
import { seasonName } from '@podpal/core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import type { StyleProp, ViewStyle } from 'react-native';

import { Group, Icon, Row } from '@/ui';

/**
 * A season has just ended and its recap has not been opened: the way to it. Opening it marks
 * it seen; it stays on the Seasons page after that.
 */
export function HomeRecap({ style }: { style?: StyleProp<ViewStyle> }) {
  const queryClient = useQueryClient();
  const pending = useQuery(seasonsGetPendingRecapOptions());
  const seen = useMutation(seasonsMarkRecapSeenMutation());
  const recap = pending.data;
  if (!recap) return null;
  const season = recap.season.number;

  const open = () => {
    router.push({ pathname: '/recap/[season]', params: { season: String(season) } });
    seen.mutate(
      { path: { season_number: season } },
      { onSuccess: () => queryClient.setQueryData(seasonsGetPendingRecapOptions().queryKey, null) },
    );
  };

  return (
    <Group style={style}>
      <Row leading={<Icon name="medal" size={20} />} title={`${seasonName(season)} recap`} chevron onPress={open} testID="home-recap" />
    </Group>
  );
}
