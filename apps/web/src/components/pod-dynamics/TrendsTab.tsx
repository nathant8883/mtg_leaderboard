import { statsEloChart, statsFinishSplit, statsPodFigures, statsTableSizes } from '@podpal/core';
import type { CSSProperties } from 'react';

import { usePod } from '../../contexts/PodContext';
import { useSeason } from '../../contexts/SeasonContext';
import { podDynamicsApi } from '../../services/api';
import { Avatar, EloDelta, Figures, LoadFailed, Loading } from '../../ui';
import { EloChart } from './EloChart';
import { NoGames } from './shared';
import { useLoad } from './useLoad';

interface TrendsTabProps {
  playerId?: string;
  playerName?: string | null;
  /** The player's photo. */
  playerSrc?: string | null;
}

/** The pod's three figures, then the signed-in player's Elo, table sizes and finishes. */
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
          </section>
        ) : null}

        {sizes.length > 0 ? (
          <section className="stats-panel">
            <h2 className="stats-title">Win rate by table size</h2>
            {sizes.map((size) => (
              <div key={size.size} className={size.best ? 'stats-hbar stats-hbar--best' : 'stats-hbar'}>
                <span className="stats-hbar__label">{size.label}</span>
                <span className="stats-hbar__track" aria-hidden="true">
                  <i style={{ width: `${size.winRate}%` }} />
                </span>
                <span className="stats-hbar__value">{size.winRate}%</span>
              </div>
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
