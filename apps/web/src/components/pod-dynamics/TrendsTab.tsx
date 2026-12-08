import { statsEloChart, statsFinishSplit, statsFirstSeat, statsPodFigures, statsTableSizes } from '@podpal/core';
import type { CSSProperties } from 'react';

import { usePod } from '../../contexts/PodContext';
import { useSeason } from '../../contexts/SeasonContext';
import { podDynamicsApi } from '../../services/api';
import { Avatar, EloDelta, Figures, LoadFailed, Loading } from '../../ui';
import { EloChart } from './EloChart';
import { BarRow, NoGames } from './shared';
import { useLoad } from './useLoad';

interface TrendsTabProps {
  playerId?: string;
  playerName?: string | null;
  /** The player's photo. */
  playerSrc?: string | null;
}

/** "+8 pts", "−3 pts", "Even" */
function pointsGap(gap: number): string {
  if (gap === 0) return 'Even';
  return `${gap > 0 ? '+' : '\u2212'}${Math.abs(gap)} pts`;
}

/** The pod's three figures, then the signed-in player's Elo, going first, table sizes and finishes. */
export function TrendsTab({ playerId, playerName, playerSrc }: TrendsTabProps) {
  const { selected: season } = useSeason();
  const { currentPod } = usePod();
  const { data, loading, failed, retry } = useLoad(
    () =>
      Promise.all([
        podDynamicsApi.getOverview(season),
        podDynamicsApi.getEloHistory(playerId, season),
        podDynamicsApi.getPlayerTrends(playerId, season),
      ]),
    [playerId, season, currentPod?.id],
    'stats-trends',
  );

  if (loading) return <Loading className="min-h-0 py-10" />;
  if (failed || !data) return <LoadFailed onRetry={retry} className="mt-5" />;

  const [overview, elo, trends] = data;
  if (overview.total_games === 0) return <NoGames className="mt-5" />;

  const chart = statsEloChart(elo);
  const sizes = statsTableSizes(trends.pod_size_performance);
  const firstSeat = statsFirstSeat(trends.first_player_stats);
  // Only games that recorded a finishing order have places to split
  const finish = trends.games_with_placement_data > 0 ? statsFinishSplit(trends.placement_distribution) : [];

  return (
    <>
      <Figures className="mt-5" columns={3} items={statsPodFigures(overview)} />

      <div className="mt-5">
        {chart ? (
          <section className="stats-panel">
            <h2 className="stats-title">Your Elo</h2>
            <div className="stats-elo__head">
              <Avatar name={playerName} src={playerSrc} size="s" me decorative />
              <span className="stats-elo__now">{chart.current}</span>
              <EloDelta value={chart.change} />
              {chart.change != null ? <span className="sr-only">in the latest game</span> : null}
            </div>
            <EloChart chart={chart} />
            <div className="stats-elo__days">
              {chart.days.map((day, index) => (
                <span key={index}>{day}</span>
              ))}
            </div>
            {chart.range ? (
              <dl className="stats-elo__range">
                <div>
                  <dt>
                    <i className="stats-elo__key stats-elo__key--peak" aria-hidden="true" />
                    Peak · {chart.range.peak.day}
                  </dt>
                  <dd>{chart.range.peak.elo}</dd>
                </div>
                <div>
                  <dt>
                    <i className="stats-elo__key stats-elo__key--low" aria-hidden="true" />
                    Low · {chart.range.low.day}
                  </dt>
                  <dd>{chart.range.low.elo}</dd>
                </div>
              </dl>
            ) : null}
          </section>
        ) : null}

        {firstSeat ? (
          <section className="stats-panel">
            <h2 className="stats-title">
              Going first
              <span className={`stats-title__aside stats-gap${firstSeat.gap > 0 ? ' stats-gap--up' : firstSeat.gap < 0 ? ' stats-gap--down' : ''}`}>
                {pointsGap(firstSeat.gap)}
              </span>
            </h2>
            {firstSeat.rows.map((row) => (
              <BarRow key={row.key} label={row.label} value={row.winRate} best={row.best} />
            ))}
          </section>
        ) : null}

        {sizes.length > 0 ? (
          <section className="stats-panel">
            <h2 className="stats-title">Win rate by table size</h2>
            {sizes.map((size) => (
              <BarRow key={size.size} label={size.label} value={size.winRate} best={size.best} />
            ))}
          </section>
        ) : null}

        {finish.length > 0 ? (
          <section className="stats-panel">
            <h2 className="stats-title">Where you finish</h2>
            <div className="stats-finish" aria-hidden="true">
              {finish
                .filter((share) => share.percent > 0)
                .map((share) => (
                  <i key={share.place} data-place={share.place} style={{ flex: share.percent }} />
                ))}
            </div>
            <dl className="stats-finish-legend" style={{ '--stats-cols': finish.length } as CSSProperties}>
              {finish.map((share) => (
                <div key={share.place}>
                  <dt>{share.label}</dt>
                  <dd>{share.percent}%</dd>
                </div>
              ))}
            </dl>
          </section>
        ) : null}
      </div>
    </>
  );
}
