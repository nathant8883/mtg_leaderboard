import type { PodDynamicsOverview } from '@podpal/api-client';
import { podDynamicsGetPodDynamicsOverviewOptions, seasonsListAllSeasonsOptions } from '@podpal/api-client/query';
import { legacyColors as colors, legacyRadii as radii, legacySpacing as spacing } from '@podpal/tokens';
import { useQuery, useQueryClient, type Query } from '@tanstack/react-query';
import { AlertTriangle, BarChart3, CheckCircle, GitBranch, Lightbulb, Swords, TrendingUp, XCircle, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { SeasonSelector } from '@/components/display/SeasonSelector';
import { Sheet } from '@/components/display/Sheet';
import { EmptyState } from '@/components/ui';
import { useSeason } from '@/features/stats/season';
import { StatsScroll } from '@/features/stats/StatsScroll';
import { useAuth } from '@/lib/auth/AuthProvider';

import { CombatTab } from './CombatTab';
import { DecksTab } from './DecksTab';
import { InsightsTab } from './InsightsTab';
import { LegendRow, StatTile, styles as partStyles, TileRow, TONE_COLORS } from './parts';
import { RelationshipsTab } from './RelationshipsTab';
import { balanceTone } from './shape';
import { TrendsTab } from './TrendsTab';

type TabId = 'trends' | 'relationships' | 'combat' | 'decks' | 'insights';

const TABS: { id: TabId; label: string; icon: LucideIcon }[] = [
  { id: 'trends', label: 'Trends', icon: TrendingUp },
  { id: 'relationships', label: 'Relationships', icon: GitBranch },
  { id: 'combat', label: 'Combat', icon: Swords },
  { id: 'decks', label: 'Decks & Meta', icon: BarChart3 },
  { id: 'insights', label: 'Insights', icon: Lightbulb },
];

/** Every Pod Dynamics query, for pull-to-refresh */
function isDynamicsQuery(query: Query): boolean {
  const key: unknown = query.queryKey[0];
  return typeof key === 'object' && key !== null && '_id' in key && String(key._id).startsWith('podDynamics');
}

export function DynamicsScreen() {
  const { player } = useAuth();
  if (!player?.current_pod_id) {
    return (
      <StatsScroll>
        <EmptyState title="Join or create a pod to start tracking games" />
      </StatsScroll>
    );
  }
  return <Dynamics playerId={player.id} playerName={player.name} />;
}

function Dynamics({ playerId, playerName }: { playerId: string; playerName: string }) {
  const { seasonParam } = useSeason();
  const [tab, setTab] = useState<TabId>('trends');
  const overview = useQuery(podDynamicsGetPodDynamicsOverviewOptions({ query: { season: seasonParam } }));
  const queryClient = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: seasonsListAllSeasonsOptions().queryKey }),
        queryClient.invalidateQueries({ predicate: isDynamicsQuery }),
      ]);
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <StatsScroll
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} tintColor={colors.primary} />
      }
    >
      <SeasonSelector />
      {overview.data ? <Overview overview={overview.data} /> : overview.isPending && <OverviewPlaceholder />}
      <TabBar value={tab} onChange={setTab} />
      {tab === 'trends' && <TrendsTab playerId={playerId} season={seasonParam} />}
      {tab === 'relationships' && <RelationshipsTab playerId={playerId} season={seasonParam} />}
      {tab === 'combat' && <CombatTab season={seasonParam} />}
      {tab === 'decks' && <DecksTab season={seasonParam} playerName={playerName} />}
      {tab === 'insights' && <InsightsTab season={seasonParam} />}
    </StatsScroll>
  );
}

const BALANCE_LEVELS = [
  { tone: 'good', icon: CheckCircle, title: 'Healthy', detail: '70%+' },
  { tone: 'warn', icon: AlertTriangle, title: 'Uneven', detail: '50–69%' },
  { tone: 'bad', icon: XCircle, title: 'Imbalanced', detail: 'Under 50%' },
] as const;

function Overview({ overview }: { overview: PodDynamicsOverview }) {
  const [balanceInfo, setBalanceInfo] = useState(false);
  const balance = overview.pod_balance_score;

  return (
    <>
      <TileRow>
        <StatTile size="sm" label="Pod Games" value={overview.total_games} />
        <StatTile size="sm" label="Winners" value={overview.unique_winners} />
        <StatTile size="sm" label="Avg Time" value={overview.avg_duration_minutes ? `${overview.avg_duration_minutes}m` : 'N/A'} />
        <StatTile
          size="sm"
          label="Balance"
          value={balance === null ? 'N/A' : `${balance}%`}
          valueColor={balance === null ? colors.text : TONE_COLORS[balanceTone(balance)]}
          onPress={() => setBalanceInfo(true)}
        />
      </TileRow>
      <Sheet visible={balanceInfo} onClose={() => setBalanceInfo(false)} title="Pod Balance">
        {BALANCE_LEVELS.map(({ tone, icon: Icon, title, detail }) => (
          <LegendRow
            key={title}
            icon={<Icon color={TONE_COLORS[tone]} size={18} />}
            color={TONE_COLORS[tone]}
            title={title}
            detail={detail}
          />
        ))}
      </Sheet>
    </>
  );
}

/** Same footprint as the tiles so the tabs don't jump when they load */
function OverviewPlaceholder() {
  return (
    <TileRow>
      {[0, 1, 2, 3].map((i) => (
        <View key={i} style={[partStyles.tile, partStyles.card, styles.placeholder]} />
      ))}
    </TileRow>
  );
}

function TabBar({ value, onChange }: { value: TabId; onChange: (tab: TabId) => void }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.tabScroller}
      contentContainerStyle={styles.tabTrack}
      accessibilityRole="tablist"
    >
      {TABS.map(({ id, label, icon: Icon }) => {
        const active = id === value;
        return (
          <Pressable
            key={id}
            onPress={() => onChange(id)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            style={({ pressed }) => [styles.tab, active && styles.tabActive, pressed && !active && styles.tabPressed]}
          >
            <Icon color={active ? colors.text : colors.textMuted} size={16} />
            <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  placeholder: { height: 54 },
  // Bleed to the screen edges so tabs scroll under the gutter
  tabScroller: { marginHorizontal: -spacing.lg, flexGrow: 0 },
  tabTrack: { gap: spacing.sm, paddingHorizontal: spacing.lg },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 40,
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  tabActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  tabPressed: { opacity: 0.7 },
  tabLabel: { color: colors.textMuted, fontSize: 14, fontWeight: '600' },
  tabLabelActive: { color: colors.text },
});
