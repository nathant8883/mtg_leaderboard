import { statsEloChart, statsFinishSplit, statsFirstSeat, statsPodFigures, statsTableSizes } from '@podpal/core';
import {
  podDynamicsGetEloHistoryOptions,
  podDynamicsGetPlayerTrendsOptions,
  podDynamicsGetPodDynamicsOverviewOptions,
} from '@podpal/api-client/query';
import { useQuery } from '@tanstack/react-query';
import { View } from 'react-native';

import { makeStyles, useTheme } from '@/theme';
import { Avatar, EloDelta, Figures, LoadFailed, Loading, Text } from '@/ui';

import { EloChart } from './EloChart';
import { BarRow, loadState, NoGames, Panel, STATE_GAP } from './parts';

interface TrendsTabProps {
  playerId: string;
  playerName: string;
  /** The player's photos, in the order to try them. */
  playerSrc: readonly string[];
  season: string;
}

/** "+8 pts", "−3 pts", "Even" */
function pointsGap(gap: number): string {
  if (gap === 0) return 'Even';
  return `${gap > 0 ? '+' : '\u2212'}${Math.abs(gap)} pts`;
}

/** The pod's three figures, then the signed-in player's Elo, going first, table sizes and finishes. */
export function TrendsTab({ playerId, playerName, playerSrc, season }: TrendsTabProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  const overview = useQuery(podDynamicsGetPodDynamicsOverviewOptions({ query: { season } }));
  const elo = useQuery(podDynamicsGetEloHistoryOptions({ query: { player_id: playerId, season } }));
  const trends = useQuery(podDynamicsGetPlayerTrendsOptions({ query: { player_id: playerId, season } }));

  const state = loadState([overview, elo, trends]);
  if (state === 'loading') return <Loading />;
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
  const firstSeat = statsFirstSeat(trends.data.first_player_stats);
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
            {chart.range ? (
              <View style={styles.range}>
                <View style={styles.rangeEnd} accessible accessibilityLabel={`Peak ${chart.range.peak.elo}, ${chart.range.peak.day}`}>
                  <Text style={styles.rangeValue}>{chart.range.peak.elo}</Text>
                  <View style={styles.rangeKey}>
                    <View style={[styles.dot, { backgroundColor: colors.accent }]} />
                    <Text variant="caption" color="textTertiary">
                      Peak · {chart.range.peak.day}
                    </Text>
                  </View>
                </View>
                <View style={styles.rangeEnd} accessible accessibilityLabel={`Low ${chart.range.low.elo}, ${chart.range.low.day}`}>
                  <Text style={styles.rangeValue}>{chart.range.low.elo}</Text>
                  <View style={styles.rangeKey}>
                    <View style={[styles.dot, styles.dotRing, { borderColor: colors.textSecondary }]} />
                    <Text variant="caption" color="textTertiary">
                      Low · {chart.range.low.day}
                    </Text>
                  </View>
                </View>
              </View>
            ) : null}
          </Panel>
        ) : null}

        {firstSeat ? (
          <Panel
            title="Going first"
            aside={pointsGap(firstSeat.gap)}
            asideColor={firstSeat.gap > 0 ? 'signalGain' : firstSeat.gap < 0 ? 'signalLoss' : 'textTertiary'}
          >
            {firstSeat.rows.map((row, index) => (
              <BarRow key={row.key} first={index === 0} label={row.label} value={row.winRate} best={row.best} />
            ))}
          </Panel>
        ) : null}

        {sizes.length > 0 ? (
          <Panel title="Win rate by table size">
            {sizes.map((size, index) => (
              <BarRow key={size.size} first={index === 0} label={size.label} value={size.winRate} best={size.best} />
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
  range: { flexDirection: 'row', gap: space[3], marginTop: 14, paddingTop: space[3], borderTopWidth: 1, borderTopColor: colors.lineSubtle },
  rangeEnd: { flex: 1, gap: space[1] },
  rangeValue: { fontFamily: type.statM.fontFamily, fontSize: 20, lineHeight: 22, color: colors.textPrimary, fontVariant: ['tabular-nums', 'lining-nums'] },
  rangeKey: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  dotRing: { backgroundColor: 'transparent', borderWidth: 2 },
  finish: { flexDirection: 'row', height: 14, gap: 2 },
  finishPart: { minWidth: 2, height: '100%', borderRadius: 2 },
  finishLegend: { flexDirection: 'row', marginTop: space[2] },
  finishEntry: { flex: 1 },
  finishValue: { fontFamily: type.statM.fontFamily, fontSize: 18, lineHeight: 20, color: colors.textPrimary, fontVariant: ['tabular-nums', 'lining-nums'] },
}));
