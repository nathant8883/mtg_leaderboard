import { describe, expect, it } from 'vitest';

import {
  buildCalendarGrid,
  buildMatrix,
  calendarLevel,
  colorCountRows,
  colorRows,
  currentForm,
  eloDomain,
  firstName,
  formatDayLabel,
  formatDaysAgo,
  formatMonthKey,
  identityColors,
  metaRows,
  placementRows,
  podSizeRows,
} from '@/features/dynamics/shape';

/** Consecutive days from a start date, with Monday = 0 weekdays like the API */
function days(start: string, n: number, counts: Record<string, number> = {}) {
  const out = [];
  const d = new Date(`${start}T00:00:00Z`);
  for (let i = 0; i < n; i++) {
    const date = d.toISOString().slice(0, 10);
    out.push({ date, count: counts[date] ?? 0, weekday: (d.getUTCDay() + 6) % 7, month: d.getUTCMonth() + 1 });
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

describe('calendar bucketing', () => {
  it('is empty for no days', () => {
    expect(buildCalendarGrid([])).toEqual({ weeks: [], months: [], max: 0 });
  });

  it('pads the first week so columns start on Monday', () => {
    // 2026-10-21 is a Wednesday
    const grid = buildCalendarGrid(days('2026-10-21', 5));
    expect(grid.weeks).toHaveLength(1);
    expect(grid.weeks[0].slice(0, 2)).toEqual([null, null]);
    expect(grid.weeks[0][2]?.date).toBe('2026-10-21');
    expect(grid.weeks[0][6]?.date).toBe('2026-10-25');
  });

  it('pads the last week and keeps every day in order', () => {
    // Monday 2026-10-19 for 10 days: one full week plus Mon-Wed
    const input = days('2026-10-19', 10);
    const grid = buildCalendarGrid(input);
    expect(grid.weeks).toHaveLength(2);
    expect(grid.weeks.every((w) => w.length === 7)).toBe(true);
    expect(grid.weeks[1].slice(3)).toEqual([null, null, null, null]);
    const flat = grid.weeks.flat().filter((c) => c !== null).map((c) => c.date);
    expect(flat).toEqual(input.map((d) => d.date));
  });

  it('handles a full year from the API (365 days ending today)', () => {
    const grid = buildCalendarGrid(days('2025-10-21', 365));
    expect(grid.weeks.length).toBeGreaterThanOrEqual(53);
    expect(grid.weeks.flat().filter(Boolean)).toHaveLength(365);
    // One label per month, in order, never crowded
    const labels = grid.months.map((m) => m.label);
    expect(labels.slice(0, 3)).toEqual(['Nov', 'Dec', 'Jan']);
    expect(labels[labels.length - 1]).toBe('Oct');
    for (let i = 1; i < grid.months.length; i++) {
      expect(grid.months[i].week - grid.months[i - 1].week).toBeGreaterThanOrEqual(3);
    }
  });

  it('keeps the opening month when the next one is far enough away', () => {
    const grid = buildCalendarGrid(days('2026-01-01', 60));
    expect(grid.months[0]).toEqual({ label: 'Jan', week: 0 });
    expect(grid.months[1].label).toBe('Feb');
  });

  it('buckets counts into quartiles of the busiest day', () => {
    const grid = buildCalendarGrid(
      days('2026-10-19', 7, { '2026-10-19': 1, '2026-10-20': 2, '2026-10-21': 3, '2026-10-22': 4 }),
    );
    expect(grid.max).toBe(4);
    expect(grid.weeks[0].map((c) => c?.level)).toEqual([1, 2, 3, 4, 0, 0, 0]);
    expect(calendarLevel(0, 0)).toBe(0);
    expect(calendarLevel(5, 5)).toBe(4);
  });
});

describe('matchup matrix layout', () => {
  const players = [
    { id: 'a', name: 'Alice Smith' },
    { id: 'b', name: 'Bob' },
    { id: 'c', name: 'Cara' },
  ];
  const matchups = {
    a: { b: { games: 10, wins: 4, losses: 6, win_rate: 40 }, c: { games: 2, wins: 1, losses: 1, win_rate: 50 } },
    b: { a: { games: 10, wins: 2, losses: 8, win_rate: 20 } },
  };

  it('lays out a square grid with a diagonal', () => {
    const rows = buildMatrix(players, matchups);
    expect(rows.map((r) => r.player.id)).toEqual(['a', 'b', 'c']);
    rows.forEach((row, i) => {
      expect(row.cells).toHaveLength(3);
      expect(row.cells[i]).toEqual({ kind: 'self' });
    });
  });

  it('rates only matchups with enough games', () => {
    const [a, b, c] = buildMatrix(players, matchups);
    expect(a.cells[1]).toMatchObject({ kind: 'rated', winRate: 40, tier: 'S', games: 10 });
    expect(a.cells[2]).toMatchObject({ kind: 'few', games: 2 });
    expect(b.cells[0]).toMatchObject({ kind: 'rated', tier: 'D' });
    expect(b.cells[2]).toEqual({ kind: 'empty' });
    expect(c.cells[0]).toEqual({ kind: 'empty' });
  });

  it('takes a custom minimum', () => {
    const [a] = buildMatrix(players, matchups, 2);
    expect(a.cells[2]).toMatchObject({ kind: 'rated', tier: 'S' });
  });

  it('shortens names to the first word', () => {
    expect(firstName('Alice Smith')).toBe('Alice');
    expect(firstName('  Bob  ')).toBe('Bob');
  });
});

describe('trend helpers', () => {
  it('reads form from the last five points', () => {
    const pts = (rates: number[]) => rates.map((win_rate) => ({ win_rate }));
    expect(currentForm(pts([0, 10, 20, 30, 40, 45]))).toBe('hot');
    expect(currentForm(pts([50, 40, 30, 20, 10]))).toBe('cold');
    expect(currentForm(pts([25, 27, 24, 28]))).toBe('stable');
    expect(currentForm(pts([30]))).toBe('stable');
  });

  it('pads the Elo domain to multiples of 50', () => {
    expect(eloDomain([1000, 1012])).toEqual([950, 1100]);
    expect(eloDomain([800, 1400])).toEqual([700, 1500]);
    expect(eloDomain([])).toEqual([950, 1050]);
  });

  it('orders pod sizes and compares to a fair share', () => {
    const rows = podSizeRows({
      '5': { games: 4, wins: 1, win_rate: 25 },
      '3': { games: 6, wins: 3, win_rate: 50 },
      '4': { games: 10, wins: 2, win_rate: 20 },
    });
    expect(rows.map((r) => r.label)).toEqual(['3P', '4P', '5P']);
    expect(rows.map((r) => r.aboveExpected)).toEqual([true, false, true]);
    expect(rows[1].expected).toBe(25);
  });

  it('lists placements that happened, in order', () => {
    const rows = placementRows({
      '2': { count: 3, percentage: 30 },
      '1': { count: 5, percentage: 50 },
      '3': { count: 0, percentage: 0 },
      '4': { count: 2, percentage: 20 },
    });
    expect(rows.map((r) => r.label)).toEqual(['1st', '2nd', '4th']);
  });
});

describe('color helpers', () => {
  it('keeps WUBRG order and drops unplayed colors', () => {
    const rows = colorRows({
      G: { games: 3, wins: 1, win_rate: 33.3 },
      W: { games: 5, wins: 2, win_rate: 40 },
      U: { games: 0, wins: 0, win_rate: 0 },
    });
    expect(rows.map((r) => r.color)).toEqual(['W', 'G']);
  });

  it('sorts color counts by number of colors', () => {
    const rows = colorCountRows({
      '3-Color': { games: 2, wins: 1, win_rate: 50 },
      Mono: { games: 4, wins: 1, win_rate: 25 },
      Colorless: { games: 1, wins: 0, win_rate: 0 },
      '2-Color': { games: 3, wins: 1, win_rate: 33 },
    });
    expect(rows.map((r) => r.label)).toEqual(['Colorless', 'Mono', '2-Color', '3-Color']);
  });

  it('folds the meta tail into Other', () => {
    const meta = Object.fromEntries(
      ['WU', 'B', 'RG', 'C', 'WUBRG', 'G', 'UR'].map((id, i) => [id, { count: 10 - i, percentage: 10 - i }]),
    );
    const { rows, other } = metaRows(meta, 4);
    expect(rows.map((r) => r.identity)).toEqual(['WU', 'B', 'RG']);
    expect(other).toEqual({ identity: 'Other', count: 7 + 6 + 5 + 4, percentage: 22 });
    expect(metaRows({ W: { count: 1, percentage: 100 } }).other).toBeNull();
  });

  it('splits identities into colors', () => {
    expect(identityColors('WUB')).toEqual(['W', 'U', 'B']);
    expect(identityColors('C')).toEqual([]);
  });
});

describe('formatting', () => {
  it('formats months, days and gaps', () => {
    expect(formatMonthKey('2026-03')).toBe('Mar 2026');
    expect(formatDayLabel('2026-10-04')).toBe('Oct 4');
    expect(formatDaysAgo(0)).toBe('Today');
    expect(formatDaysAgo(1)).toBe('Yesterday');
    expect(formatDaysAgo(9)).toBe('9d ago');
  });
});
