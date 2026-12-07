import { seasonsListAllSeasonsOptions } from '@podpal/api-client/query';
import { useQueryClient, type Query } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { SeasonSelector } from '@/components/display/SeasonSelector';
import { useSeason } from '@/features/stats/season';
import { useAuth } from '@/lib/auth/AuthProvider';
import { makeStyles } from '@/theme';
import { Button, EmptyState, Screen, Tabs, TopBar, avatarSrc } from '@/ui';

import { CombatTab } from './CombatTab';
import { DecksTab } from './DecksTab';
import { STATS_KEY } from './games';
import { InsightsTab } from './InsightsTab';
import { RivalsTab } from './RivalsTab';
import { TrendsTab } from './TrendsTab';

const STATS_TABS = ['trends', 'decks', 'combat', 'rivals', 'insights'] as const;
type StatsTab = (typeof STATS_TABS)[number];

const TABS: { value: StatsTab; label: string }[] = [
  { value: 'trends', label: 'Trends' },
  { value: 'decks', label: 'Decks' },
  { value: 'combat', label: 'Combat' },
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

/** Stats: the pod's season in five tabs. The tab is in the address (`?tab=`). */
export function DynamicsScreen() {
  const styles = useStyles();
  const { player } = useAuth();
  const { seasonParam } = useSeason();
  const params = useLocalSearchParams<{ tab?: string }>();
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

  return (
    <Screen refreshing={refreshing} onRefresh={() => void onRefresh()}>
      <TopBar title="Stats" actions={<SeasonSelector />} />
      {/* Tabs are one page: moving between them leaves a single entry for back */}
      <Tabs tabs={TABS} value={tab} onChange={(next) => router.setParams({ tab: next })} label="Stats" style={styles.tabs} />
      <View accessibilityRole="tabpanel" accessibilityLabel={TABS.find((entry) => entry.value === tab)?.label}>
        {tab === 'trends' && <TrendsTab {...me} season={seasonParam} />}
        {tab === 'decks' && <DecksTab season={seasonParam} />}
        {tab === 'combat' && <CombatTab playerId={me.playerId} season={seasonParam} />}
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
