import { matchesGetAllMatches, type MatchResponse } from '@podpal/api-client';
import { matchesGetAllMatchesQueryKey } from '@podpal/api-client/query';
import { filterGames, gameFilterChips, groupGamesByWeek, type GameFilter, type GameWeek, type QueuedMatch } from '@podpal/core';
import { useQuery } from '@tanstack/react-query';
import { router, Stack } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, RefreshControl, ScrollView, View } from 'react-native';

import { UnsyncedGamesSheet, useUnsyncedGames } from '@/components/shell/UnsyncedGames';
import { LoadingBlock } from '@/features/events/parts';
import { GameRow, WaitingGameRow, type WaitingGame } from '@/features/stats/MatchCard';
import { usePullToRefresh } from '@/features/stats/usePullToRefresh';
import { useAuth } from '@/lib/auth/AuthProvider';
import { makeStyles } from '@/theme';
import { Button, Chip, EmptyState, Group, Screen, Text, TopBar, useRefreshTint } from '@/ui';

const PAGE = 100;

/** Every game of the current pod, newest first. The route answers a page at a time. */
async function loadAllGames(signal: AbortSignal): Promise<MatchResponse[]> {
  const games: MatchResponse[] = [];
  for (let skip = 0; ; skip += PAGE) {
    const { data } = await matchesGetAllMatches({ query: { limit: PAGE, skip }, signal, throwOnError: true });
    games.push(...data);
    if (data.length < PAGE) break;
  }
  return games;
}

/** A game in the device's queue, in the words its row shows. */
function waitingGame(queued: QueuedMatch): WaitingGame {
  const { matchData, metadata } = queued;
  return {
    id: queued.id,
    winnerName: metadata.playerSnapshots.find((player) => player.id === matchData.winner_player_id)?.name ?? 'Unknown player',
    deckName: metadata.deckSnapshots.find((deck) => deck.id === matchData.winner_deck_id)?.name ?? 'Unknown deck',
    status: queued.status,
  };
}

function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

/** Games: every game the pod has played, by week, with the ones still waiting to sync on top. */
export default function GamesScreen() {
  const styles = useStyles();
  const tint = useRefreshTint();
  const { player } = useAuth();
  const podId = player?.current_pod_id ?? null;
  const myId = player?.id ?? null;

  const games = useQuery({
    queryKey: [...matchesGetAllMatchesQueryKey({ query: { limit: PAGE } }), 'all', podId],
    queryFn: ({ signal }) => loadAllGames(signal),
  });
  const queue = useUnsyncedGames();
  const { refreshing, onRefresh } = usePullToRefresh([games]);
  const [filter, setFilter] = useState<GameFilter>('all');
  const [queueOpen, setQueueOpen] = useState(false);
  const today = useMemo(() => new Date(), []);

  // A game that leaves the queue has reached the server: ask for the list again
  const waitingCount = queue.pending.length;
  const lastWaiting = useRef(waitingCount);
  const { refetch } = games;
  useEffect(() => {
    if (waitingCount < lastWaiting.current) void refetch();
    lastWaiting.current = waitingCount;
  }, [waitingCount, refetch]);

  const all = games.data;
  const waiting = useMemo(() => queue.pending.map(waitingGame), [queue.pending]);
  const chips = useMemo(() => gameFilterChips(all ?? [], myId), [all, myId]);
  // A filter the list no longer offers (another pod, a reload) falls back to everything
  const chosen = chips.some((chip) => chip.filter === filter) ? filter : 'all';
  const shown = useMemo(() => filterGames(all ?? [], chosen, myId), [all, chosen, myId]);
  const weeks = useMemo(() => groupGamesByWeek(shown, today), [shown, today]);

  const loading = games.isPending;
  const failed = games.isError && !all;
  const nothing = !loading && !failed && (all?.length ?? 0) === 0 && waiting.length === 0;

  const head = (
    <>
      <TopBar
        title="Games"
        onBack={goBack}
        actions={
          all && all.length > 0 ? (
            <Text variant="label" color="textSecondary" tabular accessibilityLabel={`${shown.length} games`}>
              {shown.length}
            </Text>
          ) : undefined
        }
      />

      {chips.length > 1 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.filters}
          contentContainerStyle={styles.filtersContent}
          accessibilityRole="tablist"
          accessibilityLabel="Show"
        >
          {chips.map((chip) => (
            <Chip key={chip.filter} on={chosen === chip.filter} onPress={() => setFilter(chip.filter)}>
              {chip.label}
            </Chip>
          ))}
        </ScrollView>
      ) : null}

      {loading ? <LoadingBlock /> : null}

      {nothing ? (
        <EmptyState icon="dice" title="No games yet" style={styles.empty}>
          <Button size="s" href={{ pathname: '/tracker', params: { mode: podId ? 'new' : 'quick' } }}>
            Start a game
          </Button>
        </EmptyState>
      ) : null}

      {waiting.length > 0 ? (
        <View>
          <Text variant="label" color="textTertiary" style={styles.week} accessibilityRole="header">
            Waiting to sync
          </Text>
          <Group>
            {waiting.map((game) => (
              <WaitingGameRow key={game.id} game={game} onOpen={() => setQueueOpen(true)} />
            ))}
          </Group>
        </View>
      ) : null}

      {failed ? (
        <EmptyState icon="list" title="Games didn't load" style={styles.empty}>
          <Button size="s" onPress={() => void games.refetch()}>
            Try again
          </Button>
        </EmptyState>
      ) : null}
    </>
  );

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <Screen scroll={false} gutter={false}>
        <FlatList<GameWeek<MatchResponse>>
          data={weeks}
          keyExtractor={(week) => week.key}
          renderItem={({ item: week }) => (
            <View>
              <Text variant="label" color="textTertiary" style={styles.week} accessibilityRole="header">
                {week.label}
              </Text>
              <Group>
                {week.games.map((game) => (
                  <GameRow key={game.id} game={game} today={today} />
                ))}
              </Group>
            </View>
          )}
          ListHeaderComponent={head}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} {...tint} />}
          contentContainerStyle={styles.content}
        />
      </Screen>
      <UnsyncedGamesSheet open={queueOpen} onClose={() => setQueueOpen(false)} queue={queue} />
    </>
  );
}

const useStyles = makeStyles(({ space }) => ({
  content: { paddingHorizontal: space.gutter, paddingBottom: space[8] },
  // One line that runs to the screen's edge and scrolls when it is full
  filters: { marginTop: 6, marginHorizontal: -space.gutter, flexGrow: 0 },
  filtersContent: { gap: space[2], paddingHorizontal: space.gutter },
  week: { marginTop: 22, marginBottom: space[2] },
  empty: { marginTop: space[4] },
}));
