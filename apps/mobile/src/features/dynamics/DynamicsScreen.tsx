import { seasonsListAllSeasonsOptions } from '@podpal/api-client/query';
import { useQueryClient, type Query } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { PowerRankingsScreen } from '@/features/power/PowerRankingsScreen';
import { SeasonSelector } from '@/features/stats/SeasonSelector';
import { useSeason } from '@/features/stats/season';
import { useAuth } from '@/lib/auth/AuthProvider';
import { makeStyles } from '@/theme';
import { Button, EmptyState, Screen, Tabs, TopBar, avatarSrc } from '@/ui';

import { DecksTab } from './DecksTab';
import { STATS_KEY } from './games';
import { InsightsTab } from './InsightsTab';
import { RivalsTab } from './RivalsTab';
import { TrendsTab } from './TrendsTab';

const STATS_TABS = ['trends', 'power', 'decks', 'rivals', 'insights'] as const;
type StatsTab = (typeof STATS_TABS)[number];

const TABS: { value: StatsTab; label: string }[] = [
  { value: 'trends', label: 'Trends' },
  { value: 'power', label: 'Power' },
  { value: 'decks', label: 'Decks' },
  { value: 'rivals', label: 'Rivals' },
  { value: 'insights', label: 'Insights' },
];

/** Every request the tabs make, for pull to refresh. */
function isStatsQuery(query: Query): boolean {
  const key: unknown = query.queryKey[0];
  if (key === STATS_KEY) return true;
  if (typeof key !== 'object' || key === null || !('_id' in key)) return false;
  const id = String(key._id);
  return id.startsWith('podDynamics') || id === 'leaderboardGetDeckLeaderboard';
}

/** Stats: the pod's season in five tabs. The tab is in the address (`?tab=`); Power's `?deck=` is the deck it was opened from. */
export function DynamicsScreen() {
  const styles = useStyles();
  const { player } = useAuth();
  const { seasonParam } = useSeason();
  const params = useLocalSearchParams<{ tab?: string; deck?: string }>();
  const tab = STATS_TABS.find((value) => value === params.tab) ?? 'trends';
  const queryClient = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);

  if (!player?.current_pod_id) {
    return (
      <Screen>
        <TopBar title="Stats" />
        <EmptyState icon="users" title="No pod yet" style={styles.state}>
          <Button size="s" href="/">
            Join or start a pod
          </Button>
        </EmptyState>
      </Screen>
    );
  }

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: seasonsListAllSeasonsOptions().queryKey }),
        queryClient.invalidateQueries({ predicate: isStatsQuery }),
      ]);
    } finally {
      setRefreshing(false);
    }
  };

  const me = { playerId: player.id, playerName: player.name, playerSrc: avatarSrc(player.custom_avatar, player.picture) };

  // Power opened from a deck's rank: back returns to the deck
  const from = tab === 'power' ? (params.deck ?? null) : null;
  const back = from
    ? () => (router.canGoBack() ? router.back() : router.replace({ pathname: '/deck/[deckId]', params: { deckId: from, tab: 'power' } }))
    : undefined;
  const header = (
    <>
      <TopBar title="Stats" onBack={back} actions={<SeasonSelector />} />
      {/* Tabs are one page: moving between them leaves a single entry for back */}
      <Tabs tabs={TABS} value={tab} onChange={(next) => router.setParams({ tab: next, deck: undefined })} label="Stats" style={styles.tabs} />
    </>
  );

  // Power is its own screen: the rankings measure their own scroll
  if (tab === 'power') return <PowerRankingsScreen key={from ?? ''} from={from} header={header} />;

  return (
    <Screen refreshing={refreshing} onRefresh={() => void onRefresh()}>
      {header}
      <View accessibilityRole="tabpanel" accessibilityLabel={TABS.find((entry) => entry.value === tab)?.label}>
        {tab === 'trends' && <TrendsTab {...me} season={seasonParam} />}
        {tab === 'decks' && <DecksTab season={seasonParam} />}
        {tab === 'rivals' && <RivalsTab {...me} season={seasonParam} />}
        {tab === 'insights' && <InsightsTab season={seasonParam} />}
      </View>
    </Screen>
  );
}

const useStyles = makeStyles(({ space }) => ({
  state: { marginTop: space[5] },
  tabs: { marginTop: space[3] },
}));
