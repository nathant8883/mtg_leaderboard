import { statsCalendar, statsCalendarLevel, statsLastGame, statsMonth } from '@podpal/core';
import { useLayoutEffect, useRef, type CSSProperties } from 'react';

import type { CalendarData } from '../../services/api';
import { Figures, Group, Row } from '../../ui';

interface PlayCalendarProps {
  data: CalendarData;
}

// The backend's weeks start on a Monday
const WEEKDAYS = ['Mon', '', 'Wed', '', 'Fri', '', 'Sun'];
const LEVELS = [0, 1, 2, 3, 4] as const;

/** A year of game nights as a grid of days, with when the pod plays. */
export function PlayCalendar({ data }: PlayCalendarProps) {
  const { stats } = data;
  const calendar = statsCalendar(data.calendar);
  const scroller = useRef<HTMLDivElement>(null);

  // The newest weeks are at the far end: start there
  useLayoutEffect(() => {
    const node = scroller.current;
    if (node) node.scrollLeft = node.scrollWidth;
  }, [calendar.weeks.length]);

  const days = `${stats.total_days_played} ${stats.total_days_played === 1 ? 'day' : 'days'}`;
  const games = `${stats.total_games} ${stats.total_games === 1 ? 'game' : 'games'}`;

  return (
    <>
      <div className="stats-cal">
        <div className="stats-cal__days" aria-hidden="true">
          {WEEKDAYS.map((day, index) => (
            <span key={index}>{day}</span>
          ))}
        </div>
        <div ref={scroller} className="stats-cal__scroll" role="img" aria-label={`${games} on ${days} in the last year`} tabIndex={0}>
          <div className="stats-cal__months" aria-hidden="true">
            {calendar.months.map((month, index) => (
              <span key={index} style={{ '--stats-week': month.week } as CSSProperties}>
                {month.label}
              </span>
            ))}
          </div>
          <div className="stats-cal__grid" aria-hidden="true">
            {calendar.weeks.map((week) =>
              week.map((day) => (
                <span
                  key={day.date}
                  className="stats-cal__day"
                  data-level={statsCalendarLevel(day.count, calendar.max)}
                  title={`${day.date}: ${day.count} ${day.count === 1 ? 'game' : 'games'}`}
                />
              )),
            )}
          </div>
        </div>
      </div>
      <div className="stats-cal__legend" aria-hidden="true">
        Less
        <span>
          {LEVELS.map((level) => (
            <i key={level} className="stats-cal__day" data-level={level} />
          ))}
        </span>
        More
      </div>

      <Figures
        className="mt-5"
        columns={3}
        items={[
          { key: 'days', value: stats.total_days_played, label: 'Days played' },
          { key: 'session', value: stats.avg_games_per_play_day > 0 ? stats.avg_games_per_play_day : '—', label: 'Games a session' },
          { key: 'last', value: statsLastGame(stats.days_since_last_game), label: 'Last game' },
        ]}
      />

      {stats.best_weekday || stats.busiest_month || stats.longest_gap_days > 7 ? (
        <Group className="mt-4">
          {stats.best_weekday ? (
            <Row className="min-h-11" plain title="Best day" value={`${stats.best_weekday} · ${stats.best_weekday_count} ${stats.best_weekday_count === 1 ? 'game' : 'games'}`} />
          ) : null}
          {stats.busiest_month ? (
            <Row
              className="min-h-11"
              plain
              title="Busiest month"
              value={`${statsMonth(stats.busiest_month) || stats.busiest_month} · ${stats.busiest_month_count} ${stats.busiest_month_count === 1 ? 'game' : 'games'}`}
            />
          ) : null}
          {stats.longest_gap_days > 7 ? <Row className="min-h-11" plain title="Longest break" value={`${stats.longest_gap_days} days`} /> : null}
        </Group>
      ) : null}
    </>
  );
}
