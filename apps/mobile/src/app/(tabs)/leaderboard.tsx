import { leaderboardGetPlayerLeaderboardOptions } from '@podpal/api-client/query';
import { colors, spacing } from '@podpal/tokens';
import { useQuery } from '@tanstack/react-query';
import { RefreshControl, StyleSheet, View } from 'react-native';

import { AppText, Card, EmptyState, Loading, Screen } from '@/components/ui';

export default function LeaderboardScreen() {
  const leaderboard = useQuery(leaderboardGetPlayerLeaderboardOptions());

  if (leaderboard.isPending) return <Loading />;

  const ranked = (leaderboard.data ?? []).filter((entry) => entry.ranked);
  return (
    <Screen
      refreshControl={<RefreshControl refreshing={leaderboard.isRefetching} onRefresh={() => void leaderboard.refetch()} />}
    >
      <AppText variant="title">Leaderboard</AppText>
      {ranked.length === 0 && <EmptyState title="No ranked players yet" />}
      {ranked.map((entry, index) => (
        <Card key={entry.player_id} style={styles.row}>
          <AppText variant="heading" style={styles.rank}>
            {index + 1}
          </AppText>
          <View style={styles.info}>
            <AppText variant="heading">{entry.player_name}</AppText>
            <AppText variant="muted">
              {entry.wins}-{entry.losses} · {entry.games_played} games
            </AppText>
          </View>
          <AppText variant="heading" style={styles.rate}>
            {entry.win_rate}%
          </AppText>
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  rank: { width: 28, color: colors.textMuted },
  info: { flex: 1, gap: 2 },
  rate: { color: colors.accentCyan },
});
