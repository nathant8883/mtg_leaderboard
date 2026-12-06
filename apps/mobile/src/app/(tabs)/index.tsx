import {
  leaderboardGetDashboardStatsOptions,
  leaderboardGetDeckLeaderboardOptions,
  leaderboardGetPlayerLeaderboardOptions,
  matchesGetRecentMatchesOptions,
} from '@podpal/api-client/query';
import { legacyColors as colors, legacySpacing as spacing } from '@podpal/tokens';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { ActivityIndicator, RefreshControl, StyleSheet, View } from 'react-native';

import { ErrorState, Section } from '@/components/display/Section';
import { AppText, EmptyState, Screen } from '@/components/ui';
import { DynamicsLink } from '@/features/dynamics/DynamicsLink';
import { EventsHomeEntry } from '@/features/events/EventsHomeEntry';
import { rankedElos, TopDeckRow, TopPlayerRow } from '@/features/stats/LeaderboardCards';
import { MatchCard } from '@/features/stats/MatchCard';
import { SeasonBanner } from '@/features/stats/SeasonBanner';
import { StatsCards } from '@/features/stats/StatsCards';
import { useSeason } from '@/features/stats/season';
import { usePullToRefresh } from '@/features/stats/usePullToRefresh';
import { useMatchEnrichment } from '@/features/stats/useMatchEnrichment';
import { useAuth } from '@/lib/auth/AuthProvider';

export default function HomeScreen() {
  const { player } = useAuth();

  if (!player?.current_pod_id) {
    return (
      <Screen>
        <AppText variant="title">Pod Pal</AppText>
        <EmptyState title="Join or create a pod to start tracking games" />
      </Screen>
    );
  }
  return <Dashboard />;
}

function Dashboard() {
  const { seasonParam } = useSeason();
  const seasonQuery = { query: { season: seasonParam } };

  const stats = useQuery(leaderboardGetDashboardStatsOptions(seasonQuery));
  const players = useQuery(leaderboardGetPlayerLeaderboardOptions(seasonQuery));
  const decks = useQuery(leaderboardGetDeckLeaderboardOptions(seasonQuery));
  const recent = useQuery(matchesGetRecentMatchesOptions({ query: { limit: 3 } }));
  const extras = useMatchEnrichment(recent.data ?? []);
  const { refreshing, onRefresh } = usePullToRefresh([stats, players, decks, recent]);

  const topPlayers = (players.data ?? []).filter((p) => p.ranked).slice(0, 3);
  const elos = rankedElos(topPlayers);
  const topDecks = (decks.data ?? []).filter((d) => d.ranked).slice(0, 3);
  const openPlayer = (id: string) => router.push({ pathname: '/players/[playerId]', params: { playerId: id } });

  return (
    <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}>
      <SeasonBanner />

      {stats.isPending ? (
        <SectionLoading />
      ) : stats.isError ? (
        <ErrorState onRetry={() => void stats.refetch()} />
      ) : (
        <StatsCards stats={stats.data} />
      )}

      <EventsHomeEntry />
      <DynamicsLink />

      <Section
        title="Top Players"
        action="View All"
        onAction={() => router.navigate({ pathname: '/leaderboard', params: { tab: 'players' } })}
      >
        {players.isPending ? (
          <SectionLoading />
        ) : players.isError ? (
          <ErrorState onRetry={() => void players.refetch()} />
        ) : topPlayers.length === 0 ? (
          <EmptyState title="No ranked players yet" />
        ) : (
          topPlayers.map((p, i) => (
            <TopPlayerRow key={p.player_id} player={p} rank={i + 1} elos={elos} onPress={() => openPlayer(p.player_id)} />
          ))
        )}
      </Section>

      <Section
        title="Top Decks"
        action="View All"
        onAction={() => router.navigate({ pathname: '/leaderboard', params: { tab: 'decks' } })}
      >
        {decks.isPending ? (
          <SectionLoading />
        ) : decks.isError ? (
          <ErrorState onRetry={() => void decks.refetch()} />
        ) : topDecks.length === 0 ? (
          <EmptyState title="No ranked decks yet" />
        ) : (
          topDecks.map((d, i) => (
            <TopDeckRow key={d.deck_id} deck={d} rank={i + 1} onPress={() => openPlayer(d.player_id)} />
          ))
        )}
      </Section>

      <Section title="Recent Matches" action="View All" onAction={() => router.push('/matches')}>
        {recent.isPending ? (
          <SectionLoading />
        ) : recent.isError ? (
          <ErrorState onRetry={() => void recent.refetch()} />
        ) : recent.data.length === 0 ? (
          <EmptyState title="No matches yet" />
        ) : (
          recent.data.map((match) => (
            <MatchCard
              key={match.id}
              match={match}
              extras={extras}
              onPress={() => router.push({ pathname: '/matches/[matchId]', params: { matchId: match.id } })}
            />
          ))
        )}
      </Section>
    </Screen>
  );
}

function SectionLoading() {
  return (
    <View style={styles.loading}>
      <ActivityIndicator color={colors.primary} />
    </View>
  );
}

const styles = StyleSheet.create({
  loading: { paddingVertical: spacing.xl, alignItems: 'center' },
});
