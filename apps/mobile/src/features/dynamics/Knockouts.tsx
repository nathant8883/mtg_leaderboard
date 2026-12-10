import { statsKnockoutTargets, statsKnockouts } from '@podpal/core';
import { podDynamicsGetEliminationStatsOptions } from '@podpal/api-client/query';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { View } from 'react-native';

import { makeStyles } from '@/theme';
import { Avatar, Group, LoadFailed, Loading, Row, Text } from '@/ui';

import { useSeasonGames } from './games';
import { loadState, Meter, photo, StatsTitle } from './parts';

/** Rivals' last section: each player's knockouts against the leader's, and who they knock out most. */
export function Knockouts({ playerId, season }: { playerId: string; season: string }) {
  const styles = useStyles();
  const stats = useQuery(podDynamicsGetEliminationStatsOptions({ query: { season } }));

  // "Mostly" is counted from the games themselves and fills in when they arrive
  const { games, start, end } = useSeasonGames();
  const targets = useMemo(() => statsKnockoutTargets(games.data ?? [], { start, end }), [games.data, start, end]);

  const state = loadState([stats]);
  if (state === 'loading') return <Loading />;
  if (state === 'failed' || !stats.data) return <LoadFailed onRetry={() => void stats.refetch()} style={styles.state} />;

  const rows = statsKnockouts(stats.data.kill_leaders);
  if (rows.length === 0) return null;

  return (
    <>
      <StatsTitle style={styles.state}>Knockouts</StatsTitle>
      <Group>
        {rows.map((row) => {
          const target = targets[row.id];
          const word = row.knockouts === 1 ? 'knockout' : 'knockouts';
          return (
            <Row
              key={row.id}
              minHeight={70}
              leading={<Avatar name={row.name} src={photo(row.avatar)} me={row.id === playerId} decorative />}
              accessibilityLabel={`${row.name}: ${row.knockouts} ${word}${target ? `, mostly ${target.name}` : ''}`}
            >
              <View style={styles.line}>
                <Text variant="title" numberOfLines={1} style={styles.name}>
                  {row.name}
                </Text>
                <Text variant="label" color="textSecondary">
                  <Text style={styles.count}>{row.knockouts}</Text> {word}
                </Text>
              </View>
              <Meter share={row.share} tone="loss" />
              <Text variant="caption" color="textTertiary" style={styles.sub}>
                {target ? `Mostly ${target.name}` : ''}
              </Text>
            </Row>
          );
        })}
      </Group>
    </>
  );
}

const useStyles = makeStyles(({ colors, space, type }) => ({
  state: { marginTop: 26 },
  line: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: space[3], marginBottom: 7 },
  name: { flexShrink: 1, fontSize: 16 },
  count: { fontFamily: type.statM.fontFamily, fontSize: 17, lineHeight: 18, color: colors.textPrimary, fontVariant: ['tabular-nums', 'lining-nums'] },
  sub: { minHeight: 16, marginTop: 6 },
}));
