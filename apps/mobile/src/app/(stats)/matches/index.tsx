import { matchesGetAllMatches } from '@podpal/api-client';
import { matchesGetAllMatchesQueryKey } from '@podpal/api-client/query';
import { legacyColors as colors, legacySpacing as spacing } from '@podpal/tokens';
import { useInfiniteQuery } from '@tanstack/react-query';
import { router, Stack } from 'expo-router';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ErrorState } from '@/components/display/Section';
import { EmptyState, Loading } from '@/components/ui';
import { MatchCard } from '@/features/stats/MatchCard';
import { usePullToRefresh } from '@/features/stats/usePullToRefresh';
import { useMatchEnrichment } from '@/features/stats/useMatchEnrichment';

const PAGE_SIZE = 20;

export default function MatchHistoryScreen() {
  const insets = useSafeAreaInsets();
  const matches = useInfiniteQuery({
    queryKey: [...matchesGetAllMatchesQueryKey({ query: { limit: PAGE_SIZE } }), 'infinite'],
    queryFn: async ({ pageParam, signal }) => {
      const { data } = await matchesGetAllMatches({
        query: { limit: PAGE_SIZE, skip: pageParam },
        signal,
        throwOnError: true,
      });
      return data;
    },
    initialPageParam: 0,
    getNextPageParam: (lastPage, allPages) =>
      lastPage.length < PAGE_SIZE ? undefined : allPages.length * PAGE_SIZE,
  });
  const items = matches.data?.pages.flat() ?? [];
  const extras = useMatchEnrichment(items);
  const { refreshing, onRefresh } = usePullToRefresh([matches]);

  return (
    <>
      <Stack.Screen options={{ title: 'Match History' }} />
      <FlatList
        data={items}
        keyExtractor={(match) => match.id}
        renderItem={({ item }) => (
          <MatchCard
            match={item}
            extras={extras}
            onPress={() => router.push({ pathname: '/matches/[matchId]', params: { matchId: item.id } })}
          />
        )}
        onEndReached={() => {
          if (matches.hasNextPage && !matches.isFetchingNextPage) void matches.fetchNextPage();
        }}
        onEndReachedThreshold={0.5}
        ListEmptyComponent={
          matches.isPending ? (
            <Loading />
          ) : matches.isError ? (
            <ErrorState onRetry={() => void matches.refetch()} />
          ) : (
            <EmptyState title="No matches yet" />
          )
        }
        ListFooterComponent={
          matches.isFetchingNextPage ? (
            <View style={styles.footer}>
              <ActivityIndicator color={colors.primary} />
            </View>
          ) : matches.isFetchNextPageError ? (
            <ErrorState onRetry={() => void matches.fetchNextPage()} />
          ) : undefined
        }
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.lg }]}
      />
    </>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, gap: spacing.md, flexGrow: 1 },
  footer: { paddingVertical: spacing.lg, alignItems: 'center' },
});
