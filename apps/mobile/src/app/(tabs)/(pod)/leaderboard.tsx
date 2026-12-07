import { leaderboardGetDeckLeaderboardOptions, leaderboardGetPlayerLeaderboardOptions } from '@podpal/api-client/query';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Redirect, router, Stack, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { SeasonSelector } from '@/components/display/SeasonSelector';
import { invalidateEndpoints } from '@/features/manage/queries';
import { DeckStandingsGrid, PlayerStandingsList } from '@/features/stats/LeaderboardCards';
import { useSeason } from '@/features/stats/season';
import { usePullToRefresh } from '@/features/stats/usePullToRefresh';
import { useAuth } from '@/lib/auth/AuthProvider';
import { makeStyles } from '@/theme';
import { Screen, Segmented, TopBar } from '@/ui';

type Tab = 'players' | 'decks';
const TABS = [
  { value: 'players', label: 'Players' },
  { value: 'decks', label: 'Decks' },
] as const;

/** The pod's leaderboard for a season: Players and Decks. The tab is in the address. */
export default function LeaderboardScreen() {
  const { player } = useAuth();
  // Without a pod there is no leaderboard
  if (!player?.current_pod_id) return <Redirect href="/" />;
  return <Leaderboard myId={player.id} />;
}

function Leaderboard({ myId }: { myId: string }) {
  const styles = useStyles();
  const params = useLocalSearchParams<{ tab?: string }>();
  const tab: Tab = params.tab === 'decks' ? 'decks' : 'players';
  const { seasonParam } = useSeason();
  const seasonQuery = { query: { season: seasonParam } };
  const players = useQuery(leaderboardGetPlayerLeaderboardOptions(seasonQuery));
  const decks = useQuery(leaderboardGetDeckLeaderboardOptions(seasonQuery));
  // The sparklines are read again with the standings
  const queryClient = useQueryClient();
  const lines = { refetch: () => invalidateEndpoints(queryClient, ['podDynamicsGetEloHistory']) };
  const { refreshing, onRefresh } = usePullToRefresh([players, decks, lines]);

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <Stack.Screen options={{ headerShown: false }} />
      <TopBar title="Leaderboard" actions={<SeasonSelector />} />
      <Segmented style={styles.tabs} kind="tabs" label="Leaderboard" options={TABS} value={tab} onChange={(next) => router.setParams({ tab: next })} />
      <View style={styles.panel}>
        {tab === 'players' ? (
          <PlayerStandingsList
            entries={players.data}
            loading={players.isPending}
            failed={players.isError}
            onRetry={() => void players.refetch()}
            season={seasonParam}
            myId={myId}
          />
        ) : (
          <DeckStandingsGrid entries={decks.data} loading={decks.isPending} failed={decks.isError} onRetry={() => void decks.refetch()} />
        )}
      </View>
    </Screen>
  );
}

const useStyles = makeStyles(({ space }) => ({
  tabs: { marginTop: space[2] },
  panel: { marginTop: space[4] },
}));
