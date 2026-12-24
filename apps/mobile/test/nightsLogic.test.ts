import { describe, expect, it } from 'vitest';

import {
  clockParts,
  clockText,
  clockTime,
  dayFieldLabel,
  dayKey,
  discordLinkReturn,
  discordReturn,
  lengthChoices,
  minuteChoices,
  monthTitle,
  monthWeeks,
  parseDayKey,
  routeFromPushUrl,
} from '@/features/nights/nightLogic';

describe('where a push leads', () => {
  it('maps a night page to the native route', () => {
    expect(routeFromPushUrl('/events/nights/abc123')).toBe('/events/nights/abc123');
    expect(routeFromPushUrl('https://podpal.app/events/nights/abc123/')).toBe('/events/nights/abc123');
    expect(routeFromPushUrl('/events/nights/abc123?from=push')).toBe('/events/nights/abc123');
  });

  it('passes other paths through and drops what is not a path', () => {
    expect(routeFromPushUrl('/events')).toBe('/events');
    expect(routeFromPushUrl('events/nights/abc')).toBeNull();
    expect(routeFromPushUrl(undefined)).toBeNull();
    expect(routeFromPushUrl(42)).toBeNull();
  });
});

describe("Discord's way back from linking an account", () => {
  it('reads the token or how it ended', () => {
    expect(discordLinkReturn('podpal://me/settings?discord=eyJ.a-b_c')).toBe('eyJ.a-b_c');
    expect(discordLinkReturn('/me/settings?x=1&discord=cancelled')).toBe('cancelled');
  });

  it('leaves other addresses alone', () => {
    expect(discordLinkReturn('podpal://me/settings')).toBeNull();
    expect(discordLinkReturn('podpal://pod/p1?discord=connected')).toBeNull();
  });
});

describe("Discord's way back", () => {
  it('reads the pod and the result', () => {
    expect(discordReturn('podpal://pod/p1?discord=connected')).toEqual({ podId: 'p1', result: 'connected' });
    expect(discordReturn('podpal:///pod/p1?x=1&discord=cancelled')).toEqual({ podId: 'p1', result: 'cancelled' });
    expect(discordReturn('/pod/p1?discord=failed')).toEqual({ podId: 'p1', result: 'failed' });
    expect(discordReturn('podpal://pod/p1?discord=weird')).toEqual({ podId: 'p1', result: 'failed' });
  });

  it('ignores other addresses', () => {
    expect(discordReturn('podpal://pod/p1')).toBeNull();
    expect(discordReturn('podpal://link/discord?t=abc')).toBeNull();
  });
});

describe('the date sheet', () => {
  it('lays a month out in weeks from Sunday', () => {
    const weeks = monthWeeks(2026, 11); // December 2026 starts on a Tuesday
    expect(weeks).toHaveLength(5);
    expect(weeks[0].slice(0, 2)).toEqual([null, null]);
    expect(weeks[0][2]?.getDate()).toBe(1);
    expect(weeks[4][4]?.getDate()).toBe(31);
    expect(weeks[4][5]).toBeNull();
    expect(weeks.every((week) => week.length === 7)).toBe(true);
  });

  it('writes and reads form days', () => {
    expect(dayKey(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(parseDayKey('2026-01-05')?.getDate()).toBe(5);
    expect(parseDayKey('nope')).toBeNull();
    expect(monthTitle(2026, 11)).toBe('December 2026');
  });

  it('names the day in the field', () => {
    const now = new Date(2026, 11, 8, 20);
    expect(dayFieldLabel('2026-12-08', now)).toBe('Today');
    expect(dayFieldLabel('2026-12-09', now)).toBe('Tomorrow');
    expect(dayFieldLabel('2026-12-15', now)).toBe('Tue Dec 15');
    expect(dayFieldLabel('', now)).toBe('');
  });
});

describe('the time sheet', () => {
  it('splits and joins a time', () => {
    expect(clockParts('18:30')).toEqual({ hour: 6, minute: 30, pm: true });
    expect(clockParts('00:15')).toEqual({ hour: 12, minute: 15, pm: false });
    expect(clockParts('12:00')).toEqual({ hour: 12, minute: 0, pm: true });
    expect(clockTime({ hour: 12, minute: 0, pm: false })).toBe('00:00');
    expect(clockTime({ hour: 12, minute: 45, pm: true })).toBe('12:45');
    expect(clockTime({ hour: 7, minute: 5, pm: true })).toBe('19:05');
    expect(clockText('19:05')).toBe('7:05 PM');
  });

  it('keeps a minute that is between the quarters', () => {
    expect(minuteChoices(30)).toEqual([0, 15, 30, 45]);
    expect(minuteChoices(10)).toEqual([0, 10, 15, 30, 45]);
  });

  it("keeps a night's own length", () => {
    expect(lengthChoices(210)).toEqual([120, 180, 210, 240, 300]);
    expect(lengthChoices(90)).toEqual([90, 120, 180, 210, 240, 300]);
  });
});
