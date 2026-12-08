import { statsInsightIcon, statsVarietyWord } from '@podpal/core';

import { usePod } from '../../contexts/PodContext';
import { useSeason } from '../../contexts/SeasonContext';
import { podDynamicsApi } from '../../services/api';
import { Figures, Group, Icon, LoadFailed, Loading, Row, Section } from '../../ui';
import { PlayCalendar } from './PlayCalendar';
import { NoGames } from './shared';
import { useLoad } from './useLoad';

/** What the pod has been up to: notable runs, how varied its winners are, and when it plays. */
export function InsightsTab() {
  const { selected: season } = useSeason();
  const { currentPod } = usePod();
  const { data, loading, failed, retry } = useLoad(
    // The calendar is always the last year, whatever the season
    () => Promise.all([podDynamicsApi.getInsights(season), podDynamicsApi.getCalendar()]),
    [season, currentPod?.id],
    'stats-insights',
  );

  if (loading) return <Loading className="min-h-0 py-10" />;
  if (failed || !data) return <LoadFailed onRetry={retry} className="mt-5" />;

  const [insights, calendar] = data;
  const health = insights.pod_health;
  const hasInsights = insights.insights.length > 0;
  const hasHealth = health.total_players > 0;
  const hasCalendar = calendar.calendar.length > 0 && calendar.stats.total_games > 0;

  if (!hasInsights && !hasHealth && !hasCalendar) return <NoGames className="mt-5" />;

  return (
    <>
      {hasInsights ? (
        <Section title="What's happening" className="mt-5">
          <Group>
            {insights.insights.map((insight, index) => (
              <Row key={`${insight.type}-${index}`} leading={<Icon name={statsInsightIcon(insight)} className="text-accent" />}>
                <span className="block type-title">{insight.title}</span>
                <span className="block type-body-s text-text-secondary">{insight.description}</span>
              </Row>
            ))}
          </Group>
        </Section>
      ) : null}

      {hasHealth ? (
        <Section title="Pod health" className={hasInsights ? undefined : 'mt-5'}>
          <div className="flex items-baseline justify-between gap-3 type-label text-text-secondary">
            <span>Winner variety</span>
            <span className="text-text-primary">{statsVarietyWord(health.variety_score)}</span>
          </div>
          <span
            className="stats-meter mt-2"
            role="progressbar"
            aria-label="Winner variety"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(health.variety_score)}
          >
            <i style={{ width: `${Math.min(100, Math.max(0, health.variety_score))}%` }} />
          </span>
          <div className="mt-2 type-caption text-text-tertiary">
            Last {health.games_analyzed} {health.games_analyzed === 1 ? 'game' : 'games'}
          </div>
          <Figures
            className="mt-4"
            columns={4}
            items={[
              { key: 'recent', value: health.unique_winners_recent, label: 'Recent winners' },
              { key: 'upsets', value: health.underdog_wins_recent, label: 'Recent upsets' },
              { key: 'players', value: health.total_players, label: 'Players' },
              { key: 'winners', value: health.unique_winners_total, label: 'Winners all time' },
            ]}
          />
        </Section>
      ) : null}

      {hasCalendar ? (
        <Section title="Play activity" className={hasInsights || hasHealth ? undefined : 'mt-5'}>
          <PlayCalendar data={calendar} />
        </Section>
      ) : null}
    </>
  );
}
