import type { EloHistoryResponse, FirstPlayerSplit, PlayerTrendsResponse } from '@podpal/api-client';
import { podDynamicsGetEloHistoryOptions, podDynamicsGetPlayerTrendsOptions } from '@podpal/api-client/query';
import { legacyColors as colors, legacySpacing as spacing } from '@podpal/tokens';
import { useQuery } from '@tanstack/react-query';
import { Minus, Target, TrendingDown, TrendingUp, Users, Zap } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { BarList } from '@/components/charts/BarList';
import { ColumnChart } from '@/components/charts/ColumnChart';
import { LineChart } from '@/components/charts/LineChart';
import { Section } from '@/components/display/Section';
import { Sheet } from '@/components/display/Sheet';
import { EmptyState } from '@/components/ui';

import { LegendRow, StatTile, TabState, TileRow, TONE_COLORS } from './parts';
import { currentForm, eloDomain, formatDayLabel, placementRows, podSizeRows, type Form } from './shape';

const FORM: Record<Form, { label: string; color: string; icon: typeof TrendingUp }> = {
  hot: { label: 'Hot', color: TONE_COLORS.good, icon: TrendingUp },
  stable: { label: 'Stable', color: colors.textMuted, icon: Minus },
  cold: { label: 'Cold', color: TONE_COLORS.bad, icon: TrendingDown },
};

export function TrendsTab({ playerId, season }: { playerId: string; season: string }) {
  const query = { query: { player_id: playerId, season } };
  const elo = useQuery(podDynamicsGetEloHistoryOptions(query));
  const trends = useQuery(podDynamicsGetPlayerTrendsOptions(query));

  return (
    <TabState
      pending={elo.isPending || trends.isPending}
      error={elo.isError || trends.isError}
      onRetry={() => {
        void elo.refetch();
        void trends.refetch();
      }}
      empty={!trends.data || trends.data.total_games === 0}
      emptyTitle="No games yet"
    >
      {() => trends.data && <Trends trends={trends.data} elo={elo.data} allTime={season === 'all'} />}
    </TabState>
  );
}

function Trends({
  trends,
  elo,
  allTime,
}: {
  trends: PlayerTrendsResponse;
  elo: EloHistoryResponse | undefined;
  allTime: boolean;
}) {
  const [formInfo, setFormInfo] = useState(false);
  const form = FORM[currentForm(trends.win_rate_trend)];
  const asFirst = trends.first_player_stats.as_first;
  const notFirst = trends.first_player_stats.not_first;
  const consistency = trends.consistency;
  const consistencyColor =
    consistency.label === 'Very Consistent' || consistency.label === 'Consistent'
      ? TONE_COLORS.good
      : consistency.label === 'Volatile'
        ? TONE_COLORS.bad
        : colors.text;
  const podSizes = podSizeRows(trends.pod_size_performance);
  const placements = placementRows(trends.placement_distribution);

  return (
    <>
      <TileRow>
        <StatTile label="Your Games" icon={Users} value={trends.total_games} />
        <StatTile
          label="Form"
          icon={form.icon}
          iconColor={form.color}
          value={form.label}
          valueColor={form.color}
          onPress={() => setFormInfo(true)}
        />
      </TileRow>
      <TileRow>
        <StatTile
          label="Consistency"
          icon={Target}
          value={consistency.label ?? 'N/A'}
          valueColor={consistencyColor}
          detail={consistency.average_placement ? `Avg ${consistency.average_placement.toFixed(1)} place` : undefined}
          size="sm"
        />
        <StatTile
          label="Going First"
          icon={Zap}
          value={asFirst && asFirst.games > 0 ? `${asFirst.win_rate.toFixed(0)}%` : 'N/A'}
          detail={asFirst && asFirst.games > 0 ? `${asFirst.wins}W / ${asFirst.games}G` : undefined}
          size="sm"
        />
      </TileRow>

      {elo && <EloSection elo={elo} title={allTime ? 'Elo Progression' : 'Season Elo'} />}

      <Section title="By Pod Size">
        {podSizes.length === 0 ? (
          <EmptyState title="No games yet" />
        ) : (
          <>
            <ColumnChart
              columns={podSizes.map((row) => ({ label: row.label, value: row.winRate, muted: !row.aboveExpected }))}
              max={100}
              formatValue={(v) => `${Math.round(v)}%`}
            />
            <View style={styles.legend}>
              <LegendKey color={colors.primary} label="Above fair share" />
              <LegendKey color={colors.textFaint} label="At or below" />
            </View>
          </>
        )}
      </Section>

      {(trends.games_with_placement_data ?? 0) > 0 && placements.length > 0 && (
        <Section title="Placements">
          <BarList
            labelWidth={36}
            max={100}
            rows={placements.map((row) => ({
              key: row.label,
              label: row.label,
              value: row.percentage,
              valueLabel: `${Math.round(row.percentage)}%`,
              detail: `${row.count}g`,
            }))}
          />
        </Section>
      )}

      {(asFirst?.games ?? 0) + (notFirst?.games ?? 0) > 0 && (
        <Section title="Turn Order">
          <TileRow>
            <SplitTile label="First" split={asFirst} />
            <SplitTile label="Not First" split={notFirst} />
          </TileRow>
        </Section>
      )}

      <Sheet visible={formInfo} onClose={() => setFormInfo(false)} title="Form">
        {(['hot', 'stable', 'cold'] as const).map((key) => {
          const f = FORM[key];
          const Icon = f.icon;
          return (
            <LegendRow
              key={key}
              icon={<Icon color={f.color} size={18} />}
              color={f.color}
              title={f.label}
              detail={key === 'hot' ? 'Win rate up 5%+' : key === 'cold' ? 'Win rate down 5%+' : 'Within ±5%'}
            />
          );
        })}
      </Sheet>
    </>
  );
}

function SplitTile({ label, split }: { label: string; split: FirstPlayerSplit | null | undefined }) {
  const played = split && split.games > 0;
  return (
    <StatTile
      inset
      label={label}
      value={played ? `${split.win_rate.toFixed(1)}%` : 'N/A'}
      detail={split ? `${split.wins}W / ${split.games}G` : undefined}
    />
  );
}

function EloSection({ elo, title }: { elo: EloHistoryResponse; title: string }) {
  const values = elo.history.map((p) => p.elo);
  const peakIndex = elo.peak_elo == null ? -1 : values.lastIndexOf(elo.peak_elo);

  return (
    <Section title={title}>
      <TileRow>
        <StatTile inset size="sm" label="Current" value={elo.current_elo ?? '—'} />
        <StatTile inset size="sm" label="Peak" value={elo.peak_elo ?? '—'} />
        <StatTile inset size="sm" label="Lowest" value={elo.lowest_elo ?? '—'} />
        <StatTile inset size="sm" label="Games" value={elo.games_rated} />
      </TileRow>
      {values.length < 2 ? (
        <EmptyState title="No rated games yet" />
      ) : (
        <LineChart
          values={values}
          domain={eloDomain(values)}
          baseline={1000}
          markIndex={peakIndex >= 0 ? peakIndex : undefined}
          formatX={(i) => (elo.history[i] ? formatDayLabel(elo.history[i].date) : '')}
          renderReadout={(index) => {
            const point = elo.history[index ?? elo.history.length - 1];
            return (
              <View style={styles.readout}>
                <Text style={styles.readoutDate}>{formatDayLabel(point.date)}</Text>
                <Text style={styles.readoutValue}>{point.elo}</Text>
                {point.change !== 0 && (
                  <Text style={[styles.readoutChange, { color: point.change > 0 ? TONE_COLORS.good : TONE_COLORS.bad }]}>
                    {point.change > 0 ? `+${point.change}` : point.change}
                  </Text>
                )}
              </View>
            );
          }}
        />
      )}
    </Section>
  );
}

function LegendKey({ color, label }: { color: string; label: string }) {
  return (
    <View style={styles.legendKey}>
      <View style={[styles.swatch, { backgroundColor: color }]} />
      <Text style={styles.legendLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  legend: { flexDirection: 'row', justifyContent: 'center', gap: spacing.lg },
  legendKey: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatch: { width: 10, height: 10, borderRadius: 2 },
  legendLabel: { color: colors.textMuted, fontSize: 12 },
  readout: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm, minHeight: 24 },
  readoutDate: { color: colors.textMuted, fontSize: 12 },
  readoutValue: { color: colors.text, fontSize: 16, fontWeight: '700', fontVariant: ['tabular-nums'] },
  readoutChange: { fontSize: 12, fontWeight: '600' },
});
