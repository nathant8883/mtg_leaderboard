import type { DeckLeaderboardEntry, PlayerLeaderboardEntry } from '@podpal/api-client';
import { leaderboardGetDeckLeaderboardOptions, leaderboardGetPlayerLeaderboardOptions } from '@podpal/api-client/query';
import { getEloTier } from '@podpal/core';
import { legacyColors as colors, legacySpacing as spacing } from '@podpal/tokens';
import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SeasonSelector } from '@/components/display/SeasonSelector';
import { SegmentedControl } from '@/components/display/SegmentedControl';
import { ErrorState } from '@/components/display/Section';
import { AppText, EmptyState, Loading, Screen } from '@/components/ui';
import { DeckLeaderboardCard, PlayerLeaderboardCard, rankedElos, withRanks } from '@/features/stats/LeaderboardCards';
import { useSeason } from '@/features/stats/season';
import { usePullToRefresh } from '@/features/stats/usePullToRefresh';
import { useAuth } from '@/lib/auth/AuthProvider';

type Tab = 'players' | 'decks';
const TABS = [
  { value: 'players', label: 'Players' },
  { value: 'decks', label: 'Decks' },
] as const;

export default function LeaderboardScreen() {
  const { player } = useAuth();
  if (!player?.current_pod_id) {
    return (
      <Screen>
        <AppText variant="title">Leaderboard</AppText>
        <EmptyState title="Join or create a pod to start tracking games" />
      </Screen>
    );
  }
  return <Leaderboard />;
}

function Leaderboard() {
  // Home's "Top Decks" link opens this tab on decks
  const { tab: tabParam } = useLocalSearchParams<{ tab?: Tab }>();
  const [tab, setTab] = useState<Tab>(tabParam ?? 'players');
  const [lastParam, setLastParam] = useState(tabParam);
  if (tabParam !== lastParam) {
    setLastParam(tabParam);
    if (tabParam) setTab(tabParam);
  }
  const { seasonParam, selected } = useSeason();
  const seasonQuery = { query: { season: seasonParam } };
  const players = useQuery(leaderboardGetPlayerLeaderboardOptions(seasonQuery));
  const decks = useQuery(leaderboardGetDeckLeaderboardOptions(seasonQuery));
  const active = tab === 'players' ? players : decks;
  const { refreshing, onRefresh } = usePullToRefresh([active]);

  const openPlayer = (id: string) => router.push({ pathname: '/players/[playerId]', params: { playerId: id } });

  const header = (
    <View style={styles.header}>
      <View style={styles.titleRow}>
        <AppText variant="title">Leaderboard</AppText>
        <SeasonSelector />
      </View>
      <SegmentedControl options={TABS} value={tab} onChange={setTab} />
    </View>
  );

  const listState = active.isPending ? (
    <Loading />
  ) : active.isError ? (
    <ErrorState onRetry={() => void active.refetch()} />
  ) : (
    <EmptyState title={tab === 'players' ? 'No players yet' : 'No decks yet'} />
  );

  const refreshControl = <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />;

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      {tab === 'players' ? (
        <PlayerList
          players={players.data ?? []}
          seasonView={selected !== 'all'}
          header={header}
          empty={listState}
          refreshControl={refreshControl}
          onPress={openPlayer}
        />
      ) : (
        <FlatList
          data={withRanks<DeckLeaderboardEntry>(decks.data ?? [])}
          keyExtractor={(item) => item.entry.deck_id}
          renderItem={({ item }) => (
            <DeckLeaderboardCard deck={item.entry} rank={item.rank} onPress={() => openPlayer(item.entry.player_id)} />
          )}
          ListHeaderComponent={header}
          ListEmptyComponent={listState}
          refreshControl={refreshControl}
          contentContainerStyle={styles.content}
        />
      )}
    </SafeAreaView>
  );
}

function PlayerList({
  players,
  seasonView,
  header,
  empty,
  refreshControl,
  onPress,
}: {
  players: PlayerLeaderboardEntry[];
  seasonView: boolean;
  header: React.ReactElement;
  empty: React.ReactElement;
  refreshControl: React.ReactElement<React.ComponentProps<typeof RefreshControl>>;
  onPress: (playerId: string) => void;
}) {
  const elos = rankedElos(players);
  return (
    <FlatList
      data={withRanks(players)}
      keyExtractor={(item) => item.entry.player_id}
      renderItem={({ item }) => (
        <PlayerLeaderboardCard
          player={item.entry}
          rank={item.rank}
          tier={item.entry.ranked ? getEloTier(item.entry.elo ?? undefined, elos) : 'D'}
          seasonView={seasonView}
          onPress={() => onPress(item.entry.player_id)}
        />
      )}
      ListHeaderComponent={header}
      ListEmptyComponent={empty}
      refreshControl={refreshControl}
      contentContainerStyle={styles.content}
    />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, gap: spacing.md, flexGrow: 1 },
  header: { gap: spacing.md, marginBottom: spacing.xs },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
});
