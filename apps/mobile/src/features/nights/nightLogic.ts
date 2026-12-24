/**
 * Pure helpers for the native game-night screens: where a push or a Discord return leads, the
 * date sheet's month, the time sheet's parts and the form's lengths. The rest of the nights
 * logic is shared with web in `@podpal/core` (areas/nights).
 */
import { NIGHT_LENGTHS, nightDayLabel } from '@podpal/core';

/** A push's `data.url` (a web path, or a whole address) as the native route, or null when it isn't one. */
export function routeFromPushUrl(url: unknown): string | null {
  if (typeof url !== 'string' || !url) return null;
  const path = url.replace(/^[a-z][a-z0-9+.-]*:\/\/[^/]*/i, '');
  if (!path.startsWith('/')) return null;
  const night = /^\/events\/nights\/([^/?#]+)\/?(?:[?#].*)?$/.exec(path);
  if (night) return `/events/nights/${night[1]}`;
  return path;
}

export type DiscordConnectResult = 'connected' | 'cancelled' | 'failed';

/** Discord's way back into the app, `podpal://pod/<podId>?discord=connected`, or null when the address is something else. */
export function discordReturn(url: string): { podId: string; result: DiscordConnectResult } | null {
  const found = /^(?:[a-z][a-z0-9+.-]*:\/\/)?\/*pod\/([^/?#]+)\/?\?(?:[^#]*&)?discord=([a-z]+)/i.exec(url);
  if (!found) return null;
  const result = found[2].toLowerCase();
  return { podId: found[1], result: result === 'connected' || result === 'cancelled' ? result : 'failed' };
}

/**
 * Discord's way back from linking an account, `podpal://me/settings?discord=<link token>`: the token, 'cancelled'
 * or 'failed'; null when the address is something else.
 */
export function discordLinkReturn(url: string): string | null {
  const found = /^(?:[a-z][a-z0-9+.-]*:\/\/)?\/*me\/settings\/?\?(?:[^#]*&)?discord=([^&#]+)/i.exec(url);
  return found ? decodeURIComponent(found[1]) : null;
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/** "2026-12-08" for a local day. */
export function dayKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** A form day ("2026-12-08") as a local date, or null. */
export function parseDayKey(key: string): Date | null {
  const found = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!found) return null;
  const date = new Date(Number(found[1]), Number(found[2]) - 1, Number(found[3]));
  return Number.isNaN(date.getTime()) ? null : date;
}

/** What the date field shows: "Today", "Tomorrow", "Tue Dec 8". */
export function dayFieldLabel(key: string, now: Date = new Date()): string {
  const date = parseDayKey(key);
  if (!date) return '';
  date.setHours(12);
  return nightDayLabel(date, now);
}

/** The weeks of a month, Sunday first; days outside the month are null. `month` is 0 to 11. */
export function monthWeeks(year: number, month: number): (Date | null)[][] {
  const first = new Date(year, month, 1);
  const days = new Date(year, month + 1, 0).getDate();
  const cells: (Date | null)[] = Array.from({ length: first.getDay() }, () => null);
  for (let day = 1; day <= days; day += 1) cells.push(new Date(year, month, day));
  while (cells.length % 7) cells.push(null);
  const weeks: (Date | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "December 2026" */
export function monthTitle(year: number, month: number): string {
  return `${MONTH_NAMES[month]} ${year}`;
}

export interface ClockParts {
  /** 1 to 12 */
  hour: number;
  minute: number;
  pm: boolean;
}

/** "18:30" as 6, 30, PM. */
export function clockParts(time: string): ClockParts {
  const found = /^(\d{1,2}):(\d{2})$/.exec(time);
  const hours = found ? Math.min(23, Number(found[1])) : 18;
  const minute = found ? Math.min(59, Number(found[2])) : 0;
  return { hour: hours % 12 || 12, minute, pm: hours >= 12 };
}

/** 6, 30, PM as "18:30". */
export function clockTime({ hour, minute, pm }: ClockParts): string {
  const hours = (hour % 12) + (pm ? 12 : 0);
  return `${pad(hours)}:${pad(minute)}`;
}

/** "18:30" as "6:30 PM". */
export function clockText(time: string): string {
  const { hour, minute, pm } = clockParts(time);
  return `${hour}:${pad(minute)} ${pm ? 'PM' : 'AM'}`;
}

/** The quarter hours, with a night's own minute when it is between them. */
export function minuteChoices(current: number): number[] {
  const quarters = [0, 15, 30, 45];
  return quarters.includes(current) ? quarters : [...quarters, current].sort((a, b) => a - b);
}

/** The form's lengths, with a night's own length when it isn't one of them. */
export function lengthChoices(current: number): number[] {
  return NIGHT_LENGTHS.includes(current) || !(current > 0) ? [...NIGHT_LENGTHS] : [...NIGHT_LENGTHS, current].sort((a, b) => a - b);
}
