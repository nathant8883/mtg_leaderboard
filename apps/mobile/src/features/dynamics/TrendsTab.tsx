import { statsEloChart, statsFinishSplit, statsPodFigures, statsTableSizes } from '@podpal/core';
import {
  podDynamicsGetEloHistoryOptions,
  podDynamicsGetPlayerTrendsOptions,
  podDynamicsGetPodDynamicsOverviewOptions,
} from '@podpal/api-client/query';
import { useQuery } from '@tanstack/react-query';
import { View } from 'react-native';

import { makeStyles, useTheme } from '@/theme';
import { Avatar, EloDelta, Figures, LoadFailed, LoadingBlock, Text } from '@/ui';

import { EloChart } from './EloChart';
import { loadState, NoGames, Panel, STATE_GAP } from './parts';

interface TrendsTabProps {
  playerId: string;
  playerName: string;
  /** The player's photos, in the order to try them. */
  playerSrc: readonly string[];
  season: string;
}

/** The pod's three figures, then the signed-in player's Elo, table sizes and finishes. */
export function TrendsTab({ playerId, playerName, playerSrc, season }: TrendsTabProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  const overview = useQuery(podDynamicsGetPodDynamicsOverviewOptions({ query: { season } }));
  const elo = useQuery(podDynamicsGetEloHistoryOptions({ query: { player_id: playerId, season } }));
  const trends = useQuery(podDynamicsGetPlayerTrendsOptions({ query: { player_id: playerId, season } }));

  const state = loadState([overview, elo, trends]);
  if (state === 'loading') return <LoadingBlock />;
  if (state === 'failed' || !overview.data || !elo.data || !trends.data) {
    return (
      <LoadFailed style={STATE_GAP}
        onRetry={() => {
          void overview.refetch();
          void elo.refetch();
          void trends.refetch();
        }}
      />
    );
  }
  if (overview.data.total_games === 0) return <NoGames />;

  const chart = statsEloChart(elo.data);
  const sizes = statsTableSizes(trends.data.pod_size_performance);
  // Only games that recorded a finishing order have places to split
  const finish = (trends.data.games_with_placement_data ?? 0) > 0 ? statsFinishSplit(trends.data.placement_distribution) : [];
  const finishColors = [colors.accent, colors.textSecondary, colors.textTertiary, colors.lineStrong];

  return (
    <>
      <Figures style={styles.figures} columns={3} items={statsPodFigures(overview.data)} />

      <View style={styles.panels}>
        {chart ? (
          <Panel title="Your Elo">
            <View style={styles.eloHead}>
              <Avatar name={playerName} src={playerSrc} size="s" me decorative />
              <Text style={styles.eloNow} accessibilityLabel={`Elo ${chart.current}`}>
                {chart.current}
              </Text>
              <EloDelta value={chart.change} />
            </View>
            <EloChart chart={chart} />
            <View style={[styles.eloDays, chart.days.length === 1 && styles.eloDaysOne]}>
              {chart.days.map((day, index) => (
                <Text key={index} variant="caption" color="textTertiary">
                  {day}
                </Text>
              ))}
            </View>
          </Panel>
        ) : null}

        {sizes.length > 0 ? (
          <Panel title="Win rate by table size">
            {sizes.map((size, index) => (
              <View key={size.size} style={[styles.bar, index > 0 && styles.barNext]} accessible accessibilityLabel={`${size.label}: ${size.winRate}%`}>
                <Text variant="label" color="textSecondary" numberOfLines={1} style={styles.barLabel}>
                  {size.label}
                </Text>
                <View style={styles.barTrack}>
                  <View style={[styles.barFill, { width: `${size.winRate}%`, backgroundColor: size.best ? colors.accent : colors.textSecondary }]} />
                </View>
                <Text style={[styles.barValue, { color: size.best ? colors.textPrimary : colors.textSecondary }]}>{size.winRate}%</Text>
              </View>
            ))}
          </Panel>
        ) : null}

        {finish.length > 0 ? (
          <Panel title="Where you finish">
            <View style={styles.finish}>
              {finish
                .filter((share) => share.percent > 0)
                .map((share) => (
                  <View key={share.place} style={[styles.finishPart, { flex: share.percent, backgroundColor: finishColors[share.place - 1] ?? colors.lineSubtle }]} />
                ))}
            </View>
            <View style={styles.finishLegend}>
              {finish.map((share) => (
                <View key={share.place} style={styles.finishEntry} accessible accessibilityLabel={`${share.label}: ${share.percent}%`}>
                  <Text style={styles.finishValue}>{share.percent}%</Text>
                  <Text variant="caption" color="textTertiary">
                    {share.label}
                  </Text>
                </View>
              ))}
            </View>
          </Panel>
        ) : null}
      </View>
    </>
  );
}

const useStyles = makeStyles(({ colors, space, type }) => ({
  figures: { marginTop: space[5] },
  panels: { marginTop: space[5] },
  eloHead: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: space[1] },
  eloNow: { fontFamily: type.displayL.fontFamily, fontSize: 32, lineHeight: 36, color: colors.textPrimary, fontVariant: ['tabular-nums', 'lining-nums'] },
  eloDays: { flexDirection: 'row', justifyContent: 'space-between' },
  eloDaysOne: { justifyContent: 'flex-end' },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  barNext: { marginTop: 10 },
  barLabel: { width: 70 },
  barTrack: { flex: 1, height: 10, borderRadius: 2, backgroundColor: colors.bgSunken, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 2 },
  barValue: { width: 44, textAlign: 'right', fontFamily: type.title.fontFamily, fontSize: 14, lineHeight: 16, fontVariant: ['tabular-nums', 'lining-nums'] },
  finish: { flexDirection: 'row', height: 14, gap: 2 },
  finishPart: { minWidth: 2, height: '100%', borderRadius: 2 },
  finishLegend: { flexDirection: 'row', marginTop: space[2] },
  finishEntry: { flex: 1 },
  finishValue: { fontFamily: type.statM.fontFamily, fontSize: 18, lineHeight: 20, color: colors.textPrimary, fontVariant: ['tabular-nums', 'lining-nums'] },
}));
