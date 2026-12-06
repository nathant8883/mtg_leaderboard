import type { Insight, PodHealth } from '@podpal/api-client';
import { podDynamicsGetAutoInsightsOptions, podDynamicsGetPlayFrequencyCalendarOptions } from '@podpal/api-client/query';
import { legacyColors as colors, legacyGradients as gradients, legacyRadii as radii, legacySpacing as spacing } from '@podpal/tokens';
import { useQuery } from '@tanstack/react-query';
import {
  Clock,
  Crown,
  Flame,
  Shuffle,
  Snowflake,
  Star,
  Swords,
  Target,
  TrendingUp,
  Trophy,
  Users,
  Zap,
  type LucideIcon,
} from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Section } from '@/components/display/Section';
import { Sheet } from '@/components/display/Sheet';

import { LegendRow, StatTile, TabState, TileRow, TONE_COLORS } from './parts';
import { PlayCalendar } from './PlayCalendar';
import { varietyLabel } from './shape';

const INSIGHT_COLORS: Record<Insight['type'], string> = {
  streak: '#FF6B6B',
  cold_streak: colors.primary,
  rising: colors.accentCyan,
  underdog: '#FFD700',
  dominant: colors.secondary,
  rivalry: '#FFA500',
  duration: colors.textMuted,
};

const INSIGHT_ICONS: Record<Insight['icon'], LucideIcon> = {
  flame: Flame,
  snowflake: Snowflake,
  'trending-up': TrendingUp,
  star: Star,
  crown: Crown,
  swords: Swords,
  clock: Clock,
  zap: Zap,
};

export function InsightsTab({ season }: { season: string }) {
  const insights = useQuery(podDynamicsGetAutoInsightsOptions({ query: { season } }));
  // The calendar is always the last 12 months, whatever the season
  const calendar = useQuery(podDynamicsGetPlayFrequencyCalendarOptions());
  const hasInsights = (insights.data?.insights.length ?? 0) > 0;
  const hasHealth = (insights.data?.pod_health.total_players ?? 0) > 0;
  const hasCalendar = (calendar.data?.calendar.length ?? 0) > 0;

  return (
    <TabState
      pending={insights.isPending || calendar.isPending}
      error={insights.isError || calendar.isError}
      onRetry={() => {
        void insights.refetch();
        void calendar.refetch();
      }}
      empty={!hasInsights && !hasHealth && !hasCalendar}
      emptyTitle="No games yet"
    >
      {() => (
        <>
          {hasInsights && insights.data && (
            <Section title="What's Happening">
              {insights.data.insights.map((insight, index) => (
                <InsightCard key={`${insight.type}-${index}`} insight={insight} />
              ))}
            </Section>
          )}
          {hasHealth && insights.data && (
            <Section title="Pod Health">
              <PodHealthMetrics health={insights.data.pod_health} />
            </Section>
          )}
          {hasCalendar && calendar.data && (
            <Section title="Play Activity">
              <PlayCalendar data={calendar.data} />
            </Section>
          )}
        </>
      )}
    </TabState>
  );
}

function InsightCard({ insight }: { insight: Insight }) {
  const color = INSIGHT_COLORS[insight.type];
  const Icon = INSIGHT_ICONS[insight.icon] ?? Star;
  return (
    <View style={[styles.insight, { backgroundColor: `${color}1A`, borderColor: `${color}4D` }]}>
      <Icon color={color} size={22} />
      <View style={styles.flex}>
        <Text style={styles.insightTitle}>{insight.title}</Text>
        <Text style={styles.insightText}>{insight.description}</Text>
      </View>
    </View>
  );
}

function PodHealthMetrics({ health }: { health: PodHealth }) {
  const [winnersInfo, setWinnersInfo] = useState(false);
  const score = health.variety_score ?? 0;
  const variety = varietyLabel(score);

  return (
    <>
      <View style={styles.variety}>
        <View style={styles.varietyHeader}>
          <View style={styles.varietyLabel}>
            <Shuffle color={colors.textMuted} size={14} />
            <Text style={styles.muted}>Winner Variety</Text>
          </View>
          <Text style={[styles.varietyValue, { color: TONE_COLORS[variety.tone] }]}>{variety.label}</Text>
        </View>
        <View style={styles.meter}>
          <View style={[styles.meterFill, { width: `${Math.max(0, Math.min(100, score))}%` }]} />
        </View>
        <View style={styles.varietyHeader}>
          <Text style={styles.small}>{health.unique_winners_recent ?? 0} winners</Text>
          <Text style={styles.small}>Last {health.games_analyzed ?? 0} games</Text>
        </View>
      </View>
      <TileRow>
        <StatTile inset size="sm" label="Players" icon={Users} value={health.total_players ?? 0} />
        <StatTile
          inset
          size="sm"
          label="All-Time Winners"
          icon={Trophy}
          value={health.unique_winners_total ?? 0}
          onPress={() => setWinnersInfo(true)}
        />
        <StatTile inset size="sm" label="Upsets" icon={Target} value={health.underdog_wins_recent ?? 0} />
      </TileRow>

      <Sheet visible={winnersInfo} onClose={() => setWinnersInfo(false)} title="All-Time Winners">
        <LegendRow
          icon={<Users color={TONE_COLORS.good} size={18} />}
          color={TONE_COLORS.good}
          title="High"
          detail="Everyone has a chance"
        />
        <LegendRow
          icon={<Trophy color={TONE_COLORS.bad} size={18} />}
          color={TONE_COLORS.bad}
          title="Low"
          detail="Possible power imbalance"
        />
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  insight: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, padding: spacing.md, borderRadius: radii.lg, borderWidth: 1 },
  insightTitle: { color: colors.text, fontSize: 14, fontWeight: '600', marginBottom: 2 },
  insightText: { color: colors.textMuted, fontSize: 12, lineHeight: 17 },
  variety: { gap: spacing.sm, padding: spacing.md, borderRadius: radii.lg, backgroundColor: colors.background },
  varietyHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  varietyLabel: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  varietyValue: { fontSize: 14, fontWeight: '600' },
  muted: { color: colors.textMuted, fontSize: 14 },
  small: { color: colors.textMuted, fontSize: 12 },
  // Meter: the unfilled track is a lighter step of the same ramp
  meter: { height: 8, borderRadius: 4, backgroundColor: 'rgba(102,126,234,0.2)', overflow: 'hidden' },
  meterFill: {
    height: '100%',
    borderRadius: 4,
    backgroundImage: `linear-gradient(90deg, ${gradients.primary[0]}, ${colors.accentCyan})`,
  },
});
