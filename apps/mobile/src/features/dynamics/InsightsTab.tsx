import { statsInsightIcon, statsVarietyWord } from '@podpal/core';
import { podDynamicsGetAutoInsightsOptions, podDynamicsGetPlayFrequencyCalendarOptions } from '@podpal/api-client/query';
import { useQuery } from '@tanstack/react-query';
import { View } from 'react-native';

import { makeStyles, useTheme } from '@/theme';
import { Group, Icon, LoadFailed, LoadingBlock, Row, Section, Text } from '@/ui';

import { loadState, Meter, NoGames, StackedFigures, STATE_GAP } from './parts';
import { PlayCalendar } from './PlayCalendar';

/** What the pod has been up to: notable runs, how varied its winners are, and when it plays. */
export function InsightsTab({ season }: { season: string }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const insights = useQuery(podDynamicsGetAutoInsightsOptions({ query: { season } }));
  // The calendar is always the last year, whatever the season
  const calendar = useQuery(podDynamicsGetPlayFrequencyCalendarOptions());

  const state = loadState([insights, calendar]);
  if (state === 'loading') return <LoadingBlock />;
  if (state === 'failed' || !insights.data || !calendar.data) {
    return (
      <LoadFailed style={STATE_GAP}
        onRetry={() => {
          void insights.refetch();
          void calendar.refetch();
        }}
      />
    );
  }

  const health = insights.data.pod_health;
  const hasInsights = insights.data.insights.length > 0;
  const hasHealth = (health.total_players ?? 0) > 0;
  const variety = health.variety_score ?? 0;
  const analyzed = health.games_analyzed ?? 0;
  const hasCalendar = calendar.data.calendar.length > 0 && (calendar.data.stats.total_games ?? 0) > 0;

  if (!hasInsights && !hasHealth && !hasCalendar) return <NoGames />;

  return (
    <>
      {hasInsights ? (
        <Section title="What's happening" style={styles.first}>
          <Group>
            {insights.data.insights.map((insight, index) => (
              <Row key={`${insight.type}-${index}`} leading={<Icon name={statsInsightIcon(insight)} color={colors.accent} />}>
                <Text variant="title">{insight.title}</Text>
                <Text variant="bodyS" color="textSecondary">
                  {insight.description}
                </Text>
              </Row>
            ))}
          </Group>
        </Section>
      ) : null}

      {hasHealth ? (
        <Section title="Pod health" style={hasInsights ? undefined : styles.first}>
          <View style={styles.variety}>
            <Text variant="label" color="textSecondary">
              Winner variety
            </Text>
            <Text variant="label">{statsVarietyWord(variety)}</Text>
          </View>
          <Meter share={variety / 100} label="Winner variety" style={styles.meter} />
          <Text variant="caption" color="textTertiary" style={styles.meter}>
            Last {analyzed} {analyzed === 1 ? 'game' : 'games'}
          </Text>
          <StackedFigures
            style={styles.figures}
            items={[
              { key: 'recent', value: health.unique_winners_recent ?? 0, label: 'Recent winners' },
              { key: 'upsets', value: health.underdog_wins_recent ?? 0, label: 'Recent upsets' },
              { key: 'players', value: health.total_players ?? 0, label: 'Players' },
              { key: 'winners', value: health.unique_winners_total ?? 0, label: 'Winners all time' },
            ]}
          />
        </Section>
      ) : null}

      {hasCalendar ? (
        <Section title="Play activity" style={hasInsights || hasHealth ? undefined : styles.first}>
          <PlayCalendar data={calendar.data} />
        </Section>
      ) : null}
    </>
  );
}

const useStyles = makeStyles(({ space }) => ({
  first: { marginTop: space[5] },
  variety: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: space[3] },
  meter: { marginTop: space[2] },
  figures: { marginTop: space[4] },
}));
