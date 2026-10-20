/**
 * Pure data shaping for Pod Dynamics: calendar bucketing, matchup matrix
 * layout and the small derivations each chart needs. No React Native imports,
 * so it runs under Vitest in Node.
 */
import type {
  CalendarDay,
  ColorRecord,
  MatchupPlayer,
  MatchupRecord,
  MetaShare,
  PlacementCount,
  PodSizePerformance,
  WinRateTrendPoint,
} from '@podpal/api-client';
import { getWinRateTier, type TierLetter } from '@podpal/core';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// ---------------------------------------------------------------------------
// Play-frequency calendar

/** 0 = no games, 1-4 = quartiles of the busiest day */
export type CalendarLevel = 0 | 1 | 2 | 3 | 4;

export interface CalendarCell {
  date: string;
  count: number;
  level: CalendarLevel;
}

export interface CalendarGrid {
  /** Week columns, Monday first; null pads days outside the range */
  weeks: (CalendarCell | null)[][];
  /** Month labels and the week column each starts over */
  months: { label: string; week: number }[];
  max: number;
}

export function calendarLevel(count: number, max: number): CalendarLevel {
  if (count <= 0 || max <= 0) return 0;
  const ratio = count / max;
  if (ratio <= 0.25) return 1;
  if (ratio <= 0.5) return 2;
  if (ratio <= 0.75) return 3;
  return 4;
}

/** Minimum week columns between two month labels so they don't overlap */
const MONTH_LABEL_GAP = 3;

/**
 * Buckets consecutive days into Monday-first week columns. Days carry their
 * own weekday (0 = Monday), so the first column is padded to line up.
 */
export function buildCalendarGrid(days: Pick<CalendarDay, 'date' | 'count' | 'weekday'>[]): CalendarGrid {
  if (days.length === 0) return { weeks: [], months: [], max: 0 };

  const max = days.reduce((m, d) => Math.max(m, d.count), 0);
  const weeks: (CalendarCell | null)[][] = [];
  let week: (CalendarCell | null)[] = Array.from({ length: days[0].weekday }, () => null);

  for (const day of days) {
    if (week.length === 7) {
      weeks.push(week);
      week = [];
    }
    week.push({ date: day.date, count: day.count, level: calendarLevel(day.count, max) });
  }
  while (week.length < 7) week.push(null);
  weeks.push(week);

  const months: CalendarGrid['months'] = [];
  weeks.forEach((column, index) => {
    const first = column.find((cell) => cell && (index === 0 || cell.date.endsWith('-01')));
    if (!first) return;
    const label = MONTHS[Number(first.date.slice(5, 7)) - 1];
    const previous = months[months.length - 1];
    if (previous && index - previous.week < MONTH_LABEL_GAP) {
      // A month starting right after the range opens replaces the partial one
      if (previous.week === 0) months.pop();
      else return;
    }
    months.push({ label, week: index });
  });

  return { weeks, months, max };
}

/** "2026-03" -> "Mar 2026" */
export function formatMonthKey(key: string): string {
  const [year, month] = key.split('-').map(Number);
  if (!year || !month) return key;
  return `${MONTHS[month - 1]} ${year}`;
}

/** "Today", "Yesterday", "12d ago" */
export function formatDaysAgo(days: number): string {
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return `${days}d ago`;
}

/** "2026-10-04" -> "Oct 4" */
export function formatDayLabel(date: string): string {
  const month = Number(date.slice(5, 7));
  const day = Number(date.slice(8, 10));
  if (!month || !day) return date;
  return `${MONTHS[month - 1]} ${day}`;
}

// ---------------------------------------------------------------------------
// Head-to-head matrix

/** Matchups below this many games show a count, not a win rate */
export const MATCHUP_MIN_GAMES = 4;

export type MatrixCell =
  | { kind: 'self' }
  | { kind: 'empty' }
  | { kind: 'few'; games: number; record: MatchupRecord }
  | { kind: 'rated'; games: number; winRate: number; tier: TierLetter; record: MatchupRecord };

export interface MatrixRow {
  player: MatchupPlayer;
  cells: MatrixCell[];
}

/** Rows are "row player vs column player", from the row player's side */
export function buildMatrix(
  players: MatchupPlayer[],
  matchups: Record<string, Record<string, MatchupRecord>>,
  minGames = MATCHUP_MIN_GAMES,
): MatrixRow[] {
  return players.map((row) => ({
    player: row,
    cells: players.map((col): MatrixCell => {
      if (row.id === col.id) return { kind: 'self' };
      const record = matchups[row.id]?.[col.id];
      if (!record || record.games === 0) return { kind: 'empty' };
      if (record.games < minGames) return { kind: 'few', games: record.games, record };
      return {
        kind: 'rated',
        games: record.games,
        winRate: record.win_rate,
        tier: getWinRateTier(record.win_rate),
        record,
      };
    }),
  }));
}

/** First word of a display name, for tight column headers */
export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] || name;
}

// ---------------------------------------------------------------------------
// Trends

export type Form = 'hot' | 'cold' | 'stable';

/** Change in rolling win rate across the last five trend points */
export function currentForm(trend: Pick<WinRateTrendPoint, 'win_rate'>[]): Form {
  const recent = trend.slice(-5);
  if (recent.length < 2) return 'stable';
  const change = recent[recent.length - 1].win_rate - recent[0].win_rate;
  if (change > 5) return 'hot';
  if (change < -5) return 'cold';
  return 'stable';
}

/** Elo axis bounds: padded by at least 50 and snapped to multiples of 50 */
export function eloDomain(values: number[]): [number, number] {
  if (values.length === 0) return [950, 1050];
  const min = Math.min(...values);
  const max = Math.max(...values);
  const padding = Math.max(50, (max - min) * 0.1);
  return [Math.floor((min - padding) / 50) * 50, Math.ceil((max + padding) / 50) * 50];
}

export interface PodSizeRow {
  label: string;
  size: number;
  winRate: number;
  games: number;
  wins: number;
  /** Fair share of wins at this table size: 1 / players */
  expected: number;
  aboveExpected: boolean;
}

export function podSizeRows(data: Record<string, PodSizePerformance>): PodSizeRow[] {
  return Object.keys(data)
    .map(Number)
    .filter((size) => Number.isFinite(size) && size > 0)
    .sort((a, b) => a - b)
    .map((size) => {
      const entry = data[String(size)];
      const expected = 100 / size;
      return {
        label: `${size}P`,
        size,
        winRate: entry.win_rate,
        games: entry.games,
        wins: entry.wins,
        expected,
        aboveExpected: entry.win_rate > expected,
      };
    });
}

export interface PlacementRow {
  place: number;
  label: string;
  count: number;
  percentage: number;
}

/** Placements that happened, in finishing order */
export function placementRows(data: Record<string, PlacementCount>): PlacementRow[] {
  return Object.entries(data)
    .map(([key, value]) => ({ place: Number(key), count: value.count, percentage: value.percentage }))
    .filter((row) => Number.isFinite(row.place) && row.count > 0)
    .sort((a, b) => a.place - b.place)
    .map((row) => ({ ...row, label: ordinal(row.place) }));
}

function ordinal(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  return `${n}${['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
}

// ---------------------------------------------------------------------------
// Decks & colors

const WUBRG = ['W', 'U', 'B', 'R', 'G'] as const;

export interface ColorRow {
  color: (typeof WUBRG)[number];
  winRate: number;
  games: number;
  wins: number;
}

/** Per-color win rates in WUBRG order, colors with games only */
export function colorRows(byColor: Record<string, ColorRecord>): ColorRow[] {
  return WUBRG.filter((c) => (byColor[c]?.games ?? 0) > 0).map((c) => ({
    color: c,
    winRate: byColor[c].win_rate,
    games: byColor[c].games,
    wins: byColor[c].wins,
  }));
}

export interface ColorCountRow {
  label: string;
  winRate: number;
  games: number;
}

/** "Mono", "2 Colors", ... in color-count order */
export function colorCountRows(byCount: Record<string, ColorRecord>): ColorCountRow[] {
  return Object.entries(byCount)
    .map(([label, record]) => ({ label, winRate: record.win_rate, games: record.games }))
    .sort((a, b) => leadingNumber(a.label) - leadingNumber(b.label));
}

function leadingNumber(label: string): number {
  const match = /\d+/.exec(label);
  // Labels without a digit ("Mono", "Colorless") sort by meaning
  if (match) return Number(match[0]);
  if (/colorless/i.test(label)) return 0;
  return 1;
}

export interface MetaRow {
  identity: string;
  count: number;
  percentage: number;
}

/**
 * Meta share by color identity, largest first. Past `limit` the tail folds
 * into one "Other" row instead of more colors.
 */
export function metaRows(meta: Record<string, MetaShare>, limit = 6): { rows: MetaRow[]; other: MetaRow | null } {
  const all = Object.entries(meta)
    .map(([identity, share]) => ({ identity, count: share.count, percentage: share.percentage }))
    .sort((a, b) => b.count - a.count);
  if (all.length <= limit) return { rows: all, other: null };
  const tail = all.slice(limit - 1);
  return {
    rows: all.slice(0, limit - 1),
    other: {
      identity: 'Other',
      count: tail.reduce((sum, r) => sum + r.count, 0),
      percentage: Math.round(tail.reduce((sum, r) => sum + r.percentage, 0) * 10) / 10,
    },
  };
}

/** Color letters of an identity key such as "WUB" or "C" */
export function identityColors(identity: string): string[] {
  return identity === 'C' ? [] : identity.split('').filter((c) => (WUBRG as readonly string[]).includes(c));
}

// ---------------------------------------------------------------------------
// Combat & insights

export type Tone = 'good' | 'neutral' | 'warn' | 'bad';

export function scoopLabel(scoopRate: number): { label: string; tone: Tone } {
  if (scoopRate >= 50) return { label: 'Tactical Retreat Expert', tone: 'bad' };
  if (scoopRate >= 30) return { label: 'Strategic Surrender', tone: 'warn' };
  if (scoopRate >= 15) return { label: 'Occasional Quitter', tone: 'neutral' };
  return { label: 'Fights to the End', tone: 'good' };
}

export function varietyLabel(score: number): { label: string; tone: Tone } {
  if (score >= 80) return { label: 'Excellent', tone: 'good' };
  if (score >= 60) return { label: 'Good', tone: 'neutral' };
  if (score >= 40) return { label: 'Fair', tone: 'warn' };
  return { label: 'Low', tone: 'bad' };
}

export function balanceTone(score: number): Tone {
  if (score >= 70) return 'good';
  if (score >= 50) return 'warn';
  return 'bad';
}
