import { describe, expect, it } from 'vitest';
import {
  defaultNightTimes,
  eloChangeLabel,
  lengthLabel,
  nightDayLabel,
  nightForHome,
  nightFormTimes,
  nightTimesToApi,
  nightWhen,
  nightsAndEvents,
  rsvpGroups,
  tableTimeLabel,
  wrapupHighlights,
  type NightLike,
} from '../src/areas/nights';

const local = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min);

describe('when a night is', () => {
  const now = local(2026, 11, 30, 14);

  it('names nearby days and dates further out', () => {
    expect(nightDayLabel(local(2026, 11, 30, 18), now)).toBe('Tonight');
    expect(nightDayLabel(local(2026, 11, 30, 12), now)).toBe('Today');
    expect(nightDayLabel(local(2026, 12, 1, 18), now)).toBe('Tomorrow');
    expect(nightDayLabel(local(2026, 11, 29, 18), now)).toBe('Yesterday');
    expect(nightDayLabel(local(2026, 12, 4, 18), now)).toBe('Fri Dec 4');
    expect(nightDayLabel(local(2027, 1, 8, 18), now)).toBe('Fri Jan 8, 2027');
  });

  it('gives the time, the range and the length', () => {
    const night = { starts_at: local(2026, 12, 1, 18).toISOString(), ends_at: local(2026, 12, 1, 21, 30).toISOString() };
    expect(nightWhen(night, now)).toEqual({ day: 'Tomorrow', time: '6:00 PM', range: '6:00 – 9:30 PM', length: '3h 30m' });
    const late = { starts_at: local(2026, 12, 1, 11).toISOString(), ends_at: local(2026, 12, 1, 14).toISOString() };
    expect(nightWhen(late, now).range).toBe('11:00 AM – 2:00 PM');
  });

  it('labels lengths and table time', () => {
    expect(lengthLabel(210)).toBe('3h 30m');
    expect(lengthLabel(180)).toBe('3h');
    expect(lengthLabel(45)).toBe('45m');
    expect(tableTimeLabel(6600)).toBe('1h 50m');
    expect(tableTimeLabel(300)).toBe('5m');
  });
});

describe('the form', () => {
  it('starts at the next 6 PM', () => {
    expect(defaultNightTimes(local(2026, 11, 30, 14))).toEqual({ date: '2026-11-30', time: '18:00', lengthMinutes: 210 });
    expect(defaultNightTimes(local(2026, 11, 30, 19)).date).toBe('2026-12-01');
    expect(defaultNightTimes(local(2026, 12, 31, 20)).date).toBe('2027-01-01');
  });

  it('turns local times into instants and back', () => {
    const api = nightTimesToApi({ date: '2026-12-01', time: '18:00', lengthMinutes: 210 })!;
    expect(new Date(api.starts_at).getTime()).toBe(local(2026, 12, 1, 18).getTime());
    expect(new Date(api.ends_at).getTime()).toBe(local(2026, 12, 1, 21, 30).getTime());
    expect(nightFormTimes(api)).toEqual({ date: '2026-12-01', time: '18:00', lengthMinutes: 210 });
  });

  it('refuses a broken day, time or length', () => {
    expect(nightTimesToApi({ date: '2026-12', time: '18:00', lengthMinutes: 60 })).toBeNull();
    expect(nightTimesToApi({ date: '2026-12-01', time: '6pm', lengthMinutes: 60 })).toBeNull();
    expect(nightTimesToApi({ date: '2026-12-01', time: '18:00', lengthMinutes: 0 })).toBeNull();
  });
});

describe('who is coming', () => {
  it('groups answers in the order given', () => {
    const groups = rsvpGroups([
      { display_name: 'Camden', answer: 'going' },
      { display_name: 'Aaron', answer: 'maybe' },
      { display_name: 'Mark', answer: 'going' },
      { display_name: 'Kyler', answer: 'no' },
    ] as const);
    expect(groups.going.map(r => r.display_name)).toEqual(['Camden', 'Mark']);
    expect(groups.maybe.map(r => r.display_name)).toEqual(['Aaron']);
    expect(groups.no.map(r => r.display_name)).toEqual(['Kyler']);
  });

  it('shows the live night at home, else the next', () => {
    const night = (id: string, status: NightLike['status']): NightLike => ({
      id, status, title: '', starts_at: '', ends_at: '', rsvps: [], game_count: 0,
    });
    expect(nightForHome([night('a', 'upcoming'), night('b', 'live')])?.id).toBe('b');
    expect(nightForHome([night('a', 'upcoming'), night('c', 'wrapped')])?.id).toBe('a');
    expect(nightForHome([night('c', 'wrapped')])).toBeNull();
  });
});

describe('the wrap-up', () => {
  it('leads with games and leaves out what did not happen', () => {
    const panels = wrapupHighlights({
      games: 3, table_seconds: 6600, longest_game: { seconds: 3000 },
      fastest_win: { seconds: 1200, player_name: 'Aaron', deck_name: 'Atraxa' },
      mvp: { player_name: 'Aaron', wins: 2, games: 3 }, most_knockouts: { player_name: 'Aaron', count: 3 },
      scoops: 0, alt_wins: 1, went_first_games: 2, went_first_wins: 1,
    });
    expect(panels.map(p => p.key)).toEqual(['games', 'mvp', 'knockouts', 'fastest', 'longest', 'first', 'alt']);
    expect(panels[0]).toEqual({ key: 'games', label: 'Games', value: '3', detail: '1h 50m at the table' });
    expect(panels[1].detail).toBe('2 of 3 won');
  });

  it('signs Elo changes', () => {
    expect(eloChangeLabel(18.4)).toBe('+18');
    expect(eloChangeLabel(-6)).toBe('−6');
    expect(eloChangeLabel(0.2)).toBe('±0');
    expect(eloChangeLabel(null)).toBe('');
  });
});

describe('the events list', () => {
  const night = (id: string, starts_at: string, status: NightLike['status']): NightLike => ({
    id, title: 'Commander night', starts_at, ends_at: starts_at, status, rsvps: [], game_count: 0,
  });

  it('puts nights to come first, soonest first, then the rest latest first', () => {
    const nights = [
      night('later', '2026-12-20T18:00:00Z', 'upcoming'),
      night('past', '2026-11-28T18:00:00Z', 'wrapped'),
      night('live', '2026-12-08T18:00:00Z', 'live'),
      night('called-off', '2026-12-02T18:00:00Z', 'cancelled'),
    ];
    const events = [
      { id: 'cup', event_date: '2026-12-01' },
      { id: 'draft', event_date: '2026-11-30T00:00:00' },
      { id: 'undated', event_date: '' },
    ];
    expect(nightsAndEvents(nights, events).map(item => item.key)).toEqual([
      'night-live',
      'night-later',
      'night-called-off',
      'event-cup',
      'event-draft',
      'night-past',
      'event-undated',
    ]);
  });

  it('is empty with nothing in it', () => {
    expect(nightsAndEvents([], [])).toEqual([]);
  });
});
