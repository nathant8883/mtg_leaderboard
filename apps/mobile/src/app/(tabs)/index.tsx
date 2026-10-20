import { leaderboardGetDashboardStatsOptions } from '@podpal/api-client/query';
import { spacing } from '@podpal/tokens';
import { useQuery } from '@tanstack/react-query';
import { RefreshControl, StyleSheet, View } from 'react-native';

import { AppText, Card, EmptyState, Loading, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth/AuthProvider';

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <Card style={styles.stat}>
      <AppText variant="label">{label}</AppText>
      <AppText variant="heading">{value}</AppText>
    </Card>
  );
}

export default function HomeScreen() {
  const { player } = useAuth();
  const stats = useQuery({ ...leaderboardGetDashboardStatsOptions(), enabled: !!player?.current_pod_id });

  if (!player?.current_pod_id) {
    return (
      <Screen>
        <AppText variant="title">Pod Pal</AppText>
        <EmptyState title="Join or create a pod to start tracking games" />
      </Screen>
    );
  }
  if (stats.isPending) return <Loading />;

  const data = stats.data;
  return (
    <Screen refreshControl={<RefreshControl refreshing={stats.isRefetching} onRefresh={() => void stats.refetch()} />}>
      <AppText variant="title">{data?.season?.label ?? 'Pod Pal'}</AppText>
      {data ? (
        <>
          <View style={styles.grid}>
            <Stat label="Games" value={data.total_games} />
            <Stat label="Players" value={data.total_players} />
            <Stat label="Decks" value={data.total_decks} />
          </View>
          {data.current_leader && (
            <Card>
              <AppText variant="label">Leader</AppText>
              <AppText variant="heading">{data.current_leader.player_name}</AppText>
              <AppText variant="muted">
                {data.current_leader.wins}W · {data.current_leader.win_rate}% win rate
              </AppText>
            </Card>
          )}
          {data.most_played_deck && (
            <Card>
              <AppText variant="label">Most played deck</AppText>
              <AppText variant="heading">{data.most_played_deck.deck_name}</AppText>
              <AppText variant="muted">{data.most_played_deck.player_name} · {data.most_played_deck.games_played} games</AppText>
            </Card>
          )}
        </>
      ) : (
        <EmptyState title="Couldn't load stats" />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', gap: spacing.md },
  stat: { flex: 1 },
});
