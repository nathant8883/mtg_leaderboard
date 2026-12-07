import type { CalendarResponse } from '@podpal/api-client';
import { statsCalendar, statsCalendarLevel, statsLastGame, statsMonth } from '@podpal/core';
import { useRef, type ComponentRef } from 'react';
import { ScrollView, View } from 'react-native';

import { makeStyles, useTheme } from '@/theme';
import { Figures, Group, Row, Text } from '@/ui';

import { mix } from './parts';

// The backend's weeks start on a Monday
const WEEKDAYS = ['Mon', '', 'Wed', '', 'Fri', '', 'Sun'];
const LEVELS = [0, 1, 2, 3, 4] as const;
/** How much of the accent a day of each level is drawn with. */
const LEVEL_SHARE = [0, 0.25, 0.45, 0.7, 1] as const;

const DAY = 12;
const GAP = 2;
const WEEK = DAY + GAP;

/** A year of game nights as a grid of days, with when the pod plays. */
export function PlayCalendar({ data }: { data: CalendarResponse }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const stats = {
    days: data.stats.total_days_played ?? 0,
    games: data.stats.total_games ?? 0,
    session: data.stats.avg_games_per_play_day ?? 0,
    bestDay: data.stats.best_weekday ?? null,
    bestDayGames: data.stats.best_weekday_count ?? 0,
    busiestMonth: data.stats.busiest_month ?? null,
    busiestMonthGames: data.stats.busiest_month_count ?? 0,
    longestBreak: data.stats.longest_gap_days ?? 0,
  };
  const calendar = statsCalendar(data.calendar);
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);

  const fill = (level: 0 | 1 | 2 | 3 | 4) => (level === 0 ? colors.bgSurface : mix(colors.accent, colors.bgSurface, LEVEL_SHARE[level]));
  const days = `${stats.days} ${stats.days === 1 ? 'day' : 'days'}`;
  const games = `${stats.games} ${stats.games === 1 ? 'game' : 'games'}`;
  const count = (value: number) => `${value} ${value === 1 ? 'game' : 'games'}`;

  return (
    <>
      <View style={styles.calendar}>
        <View style={styles.weekdays} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {WEEKDAYS.map((day, index) => (
            <Text key={index} style={styles.small}>
              {day}
            </Text>
          ))}
        </View>
        <ScrollView
          ref={scroller}
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.scroll}
          // The newest weeks are at the far end: start there
          onContentSizeChange={() => scroller.current?.scrollToEnd({ animated: false })}
          accessible
          accessibilityRole="image"
          accessibilityLabel={`${games} on ${days} in the last year`}
        >
          <View>
            <View style={[styles.months, { width: calendar.weeks.length * WEEK - GAP }]}>
              {calendar.months.map((month, index) => (
                <Text key={index} style={[styles.small, styles.month, { left: month.week * WEEK }]}>
                  {month.label}
                </Text>
              ))}
            </View>
            <View style={styles.grid}>
              {calendar.weeks.map((week, index) => (
                <View key={index} style={styles.week}>
                  {week.map((day) => (
                    <View key={day.date} style={[styles.day, { backgroundColor: fill(statsCalendarLevel(day.count, calendar.max)) }]} />
                  ))}
                </View>
              ))}
            </View>
          </View>
        </ScrollView>
      </View>
      <View style={styles.legend} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Text variant="caption" color="textTertiary">
          Less
        </Text>
        <View style={styles.levels}>
          {LEVELS.map((level) => (
            <View key={level} style={[styles.day, { backgroundColor: fill(level) }]} />
          ))}
        </View>
        <Text variant="caption" color="textTertiary">
          More
        </Text>
      </View>

      <Figures
        style={styles.figures}
        columns={3}
        items={[
          { key: 'days', value: stats.days, label: 'Days played' },
          { key: 'session', value: stats.session > 0 ? stats.session : '—', label: 'Games a session' },
          { key: 'last', value: statsLastGame(data.stats.days_since_last_game), label: 'Last game' },
        ]}
      />

      {stats.bestDay || stats.busiestMonth || stats.longestBreak > 7 ? (
        <Group style={styles.rows}>
          {stats.bestDay ? <Row minHeight={44} plain title="Best day" value={`${stats.bestDay} · ${count(stats.bestDayGames)}`} /> : null}
          {stats.busiestMonth ? (
            <Row minHeight={44} plain title="Busiest month" value={`${statsMonth(stats.busiestMonth) || stats.busiestMonth} · ${count(stats.busiestMonthGames)}`} />
          ) : null}
          {stats.longestBreak > 7 ? <Row minHeight={44} plain title="Longest break" value={`${stats.longestBreak} days`} /> : null}
        </Group>
      ) : null}
    </>
  );
}

const useStyles = makeStyles(({ colors, space, type }) => ({
  calendar: { flexDirection: 'row', gap: 6 },
  weekdays: { gap: GAP, marginTop: 18 },
  small: { fontFamily: type.caption.fontFamily, fontSize: 10, lineHeight: DAY, height: DAY, color: colors.textTertiary },
  scroll: { flex: 1 },
  months: { height: 14, marginBottom: space[1] },
  month: { position: 'absolute', top: 1 },
  grid: { flexDirection: 'row', gap: GAP },
  week: { gap: GAP },
  day: { width: DAY, height: DAY, borderRadius: 2 },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 },
  levels: { flexDirection: 'row', gap: GAP },
  figures: { marginTop: space[5] },
  rows: { marginTop: space[4] },
}));
