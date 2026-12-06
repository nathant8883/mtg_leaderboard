import type { CalendarResponse } from '@podpal/api-client';
import { legacyColors as colors, legacySpacing as spacing } from '@podpal/tokens';
import { Calendar, Clock, Gamepad2, Pause, TrendingUp, Trophy } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';

import { StatTile, TileRow } from './parts';
import {
  buildCalendarGrid,
  formatDayLabel,
  formatDaysAgo,
  formatMonthKey,
  type CalendarCell,
  type CalendarLevel,
} from './shape';

const CELL = 12;
const GAP = 3;
const STEP = CELL + GAP;
const WEEKDAY_W = 26;
const WEEKDAYS = ['Mon', '', 'Wed', '', 'Fri', '', 'Sun'];

/** One hue, more games = more opaque */
const LEVEL_COLORS: Record<CalendarLevel, string> = {
  0: colors.surfaceRaised,
  1: 'rgba(51,217,178,0.25)',
  2: 'rgba(51,217,178,0.45)',
  3: 'rgba(51,217,178,0.65)',
  4: 'rgba(51,217,178,0.95)',
};

/**
 * A year of play as a week-by-weekday heatmap. Weekday labels stay pinned
 * while the weeks scroll; it opens scrolled to today.
 */
export function PlayCalendar({ data }: { data: CalendarResponse }) {
  const grid = buildCalendarGrid(data.calendar);
  const scroll = useRef<ScrollViewInstance>(null);
  const [picked, setPicked] = useState<CalendarCell | null>(null);
  const { stats } = data;
  const lastDay = data.calendar[data.calendar.length - 1];
  const readout = picked ?? (lastDay ? { date: lastDay.date, count: lastDay.count } : null);

  return (
    <View style={styles.root}>
      {readout && (
        <Text style={styles.readout}>
          <Text style={styles.readoutDate}>{formatDayLabel(readout.date)}</Text>
          {'  '}
          {readout.count} {readout.count === 1 ? 'game' : 'games'}
        </Text>
      )}
      <View style={styles.heatmap}>
        <View style={styles.weekdays}>
          {WEEKDAYS.map((day, i) => (
            <Text key={i} style={styles.weekday}>
              {day}
            </Text>
          ))}
        </View>
        <ScrollView
          ref={scroll}
          horizontal
          showsHorizontalScrollIndicator={false}
          onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })}
        >
          <View>
            <View style={[styles.months, { width: grid.weeks.length * STEP }]}>
              {grid.months.map((m) => (
                <Text key={`${m.label}-${m.week}`} style={[styles.month, { left: m.week * STEP }]}>
                  {m.label}
                </Text>
              ))}
            </View>
            <View style={styles.weeks}>
              {grid.weeks.map((week, w) => (
                <View key={w} style={styles.week}>
                  {week.map((cell, d) =>
                    cell ? (
                      <Pressable
                        key={cell.date}
                        onPress={() => setPicked(cell)}
                        hitSlop={1}
                        accessibilityLabel={`${formatDayLabel(cell.date)}: ${cell.count}`}
                        style={[
                          styles.cell,
                          { backgroundColor: LEVEL_COLORS[cell.level] },
                          picked?.date === cell.date && styles.cellPicked,
                        ]}
                      />
                    ) : (
                      <View key={`pad-${d}`} style={styles.cell} />
                    ),
                  )}
                </View>
              ))}
            </View>
          </View>
        </ScrollView>
      </View>

      <View style={styles.scale}>
        <Text style={styles.scaleLabel}>0</Text>
        {([0, 1, 2, 3, 4] as const).map((level) => (
          <View key={level} style={[styles.cell, { backgroundColor: LEVEL_COLORS[level] }]} />
        ))}
        <Text style={styles.scaleLabel}>{grid.max}</Text>
      </View>

      <TileRow>
        <StatTile inset size="sm" label="Days Played" icon={Calendar} value={stats.total_days_played ?? 0} />
        <StatTile
          inset
          size="sm"
          label="Per Session"
          icon={Gamepad2}
          value={stats.avg_games_per_play_day ? String(stats.avg_games_per_play_day) : 'N/A'}
        />
      </TileRow>
      <TileRow>
        <StatTile
          inset
          size="sm"
          label="Best Day"
          icon={TrendingUp}
          value={stats.best_weekday ?? 'N/A'}
          detail={stats.best_weekday_count ? `${stats.best_weekday_count}g` : undefined}
        />
        <StatTile
          inset
          size="sm"
          label="Last Game"
          icon={Clock}
          value={stats.days_since_last_game == null ? 'N/A' : formatDaysAgo(stats.days_since_last_game)}
        />
      </TileRow>
      {((stats.longest_gap_days ?? 0) > 7 || stats.busiest_month) && (
        <TileRow>
          {(stats.longest_gap_days ?? 0) > 7 && (
            <StatTile inset size="sm" label="Longest Break" icon={Pause} value={`${stats.longest_gap_days}d`} />
          )}
          {stats.busiest_month && (
            <StatTile
              inset
              size="sm"
              label="Busiest Month"
              icon={Trophy}
              value={formatMonthKey(stats.busiest_month)}
              detail={stats.busiest_month_count ? `${stats.busiest_month_count}g` : undefined}
            />
          )}
        </TileRow>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.md },
  readout: { color: colors.text, fontSize: 13, fontWeight: '600' },
  readoutDate: { color: colors.textMuted, fontWeight: '400' },
  heatmap: { flexDirection: 'row' },
  weekdays: { width: WEEKDAY_W, paddingTop: 16, gap: GAP },
  weekday: { height: CELL, lineHeight: CELL, fontSize: 9, color: colors.textMuted },
  months: { height: 16 },
  month: { position: 'absolute', top: 0, fontSize: 10, color: colors.textMuted },
  weeks: { flexDirection: 'row', gap: GAP },
  week: { gap: GAP },
  cell: { width: CELL, height: CELL, borderRadius: 2 },
  cellPicked: { borderWidth: 1, borderColor: colors.text },
  scale: { flexDirection: 'row', alignItems: 'center', gap: GAP, alignSelf: 'flex-end' },
  scaleLabel: { color: colors.textMuted, fontSize: 11, marginHorizontal: 2 },
});
