/**
 * Shared logic for game nights, used by both the web and the native app: the words for when a night
 * is, who is coming, the create/edit form's times, the home card and the wrap-up panels.
 *
 * Pure, and reads the API's shapes structurally (web's hand types and the generated client's both fit).
 * Times are shown in the device's timezone; the API sends instants with an offset.
 */

export type RsvpAnswer = 'going' | 'maybe' | 'no';
export type NightStatus = 'upcoming' | 'live' | 'over' | 'wrapped' | 'cancelled';

export interface RsvpLike {
  player_id?: string | null;
  discord_user_id?: string | null;
  display_name: string;
  answer: RsvpAnswer;
  avatar?: string | null;
}

export interface NightLike {
  id: string;
  title: string;
  starts_at: string;
  ends_at: string;
  location?: string | null;
  status: NightStatus;
  rsvps: RsvpLike[];
  my_rsvp?: RsvpAnswer | null;
  game_count: number;
}

export const RSVP_ANSWERS: readonly RsvpAnswer[] = ['going', 'maybe', 'no'];
export const RSVP_LABELS: Record<RsvpAnswer, string> = { going: 'Going', maybe: 'Maybe', no: "Can't" };

/** Lengths the create form offers, in minutes. */
export const NIGHT_LENGTHS: readonly number[] = [120, 180, 210, 240, 300];
export const DEFAULT_NIGHT_LENGTH = 210;
export const DEFAULT_NIGHT_TITLE = 'Commander night';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const DAY_MS = 24 * 60 * 60 * 1000;

function dayStart(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

/** "6:00 PM" */
export function clockLabel(date: Date): string {
  const hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours % 12 || 12}:${minutes} ${hours < 12 ? 'AM' : 'PM'}`;
}

/** "Tonight", "Tomorrow", "Yesterday", "Tue Dec 1" (with the year when it isn't this year). */
export function nightDayLabel(start: Date, now: Date = new Date()): string {
  const days = Math.round((dayStart(start) - dayStart(now)) / DAY_MS);
  if (days === 0) return start.getHours() >= 17 ? 'Tonight' : 'Today';
  if (days === 1) return 'Tomorrow';
  if (days === -1) return 'Yesterday';
  const label = `${WEEKDAYS[start.getDay()]} ${MONTHS[start.getMonth()]} ${start.getDate()}`;
  return start.getFullYear() === now.getFullYear() ? label : `${label}, ${start.getFullYear()}`;
}

/** "3h 30m", "3h", "45m" */
export function lengthLabel(minutes: number): string {
  const rounded = Math.max(0, Math.round(minutes));
  const hours = Math.floor(rounded / 60);
  const mins = rounded % 60;
  if (!hours) return `${mins}m`;
  return mins ? `${hours}h ${mins}m` : `${hours}h`;
}

/** Seconds at the table as "2h 05m" or "38m". */
export function tableTimeLabel(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return hours ? `${hours}h ${String(mins).padStart(2, '0')}m` : `${mins}m`;
}

export interface NightWhen {
  day: string;      // "Tonight"
  time: string;     // "6:00 PM"
  range: string;    // "6:00 – 9:30 PM"
  length: string;   // "3h 30m"
}

export function nightWhen(night: Pick<NightLike, 'starts_at' | 'ends_at'>, now: Date = new Date()): NightWhen {
  const start = new Date(night.starts_at);
  const end = new Date(night.ends_at);
  const startClock = clockLabel(start);
  const endClock = clockLabel(end);
  const sameHalf = startClock.slice(-2) === endClock.slice(-2);
  return {
    day: nightDayLabel(start, now),
    time: startClock,
    range: `${sameHalf ? startClock.slice(0, -3) : startClock} – ${endClock}`,
    length: lengthLabel((end.getTime() - start.getTime()) / 60000),
  };
}

export interface RsvpGroups<R extends RsvpLike = RsvpLike> {
  going: R[];
  maybe: R[];
  no: R[];
}

export function rsvpGroups<R extends RsvpLike>(rsvps: readonly R[]): RsvpGroups<R> {
  const groups: RsvpGroups<R> = { going: [], maybe: [], no: [] };
  for (const r of rsvps) groups[r.answer].push(r);
  return groups;
}

/** Nights still to come or on now: the API lists those first. */
export function isAhead(night: Pick<NightLike, 'status'>): boolean {
  return night.status === 'upcoming' || night.status === 'live';
}

/** The night the home screen shows: the live one, else the next one. Null when none is coming. */
export function nightForHome<N extends NightLike>(nights: readonly N[]): N | null {
  return nights.find(n => n.status === 'live') ?? nights.find(n => n.status === 'upcoming') ?? null;
}

// ─── The create / edit form ─────────────────────────────────────

export interface NightFormTimes {
  date: string;     // "2026-12-01" (device-local day)
  time: string;     // "18:00"
  lengthMinutes: number;
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/** What a new night's form starts with: next 6 PM (today's if it's still ahead), the usual length. */
export function defaultNightTimes(now: Date = new Date()): NightFormTimes {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 18, 0);
  if (start.getTime() <= now.getTime()) start.setDate(start.getDate() + 1);
  return {
    date: `${start.getFullYear()}-${pad(start.getMonth() + 1)}-${pad(start.getDate())}`,
    time: '18:00',
    lengthMinutes: DEFAULT_NIGHT_LENGTH,
  };
}

/** A night's times as the edit form shows them. */
export function nightFormTimes(night: Pick<NightLike, 'starts_at' | 'ends_at'>): NightFormTimes {
  const start = new Date(night.starts_at);
  const end = new Date(night.ends_at);
  return {
    date: `${start.getFullYear()}-${pad(start.getMonth() + 1)}-${pad(start.getDate())}`,
    time: `${pad(start.getHours())}:${pad(start.getMinutes())}`,
    lengthMinutes: Math.round((end.getTime() - start.getTime()) / 60000),
  };
}

/** The form's local day, time and length as the instants the API takes. Null when the day or time isn't valid. */
export function nightTimesToApi(form: NightFormTimes): { starts_at: string; ends_at: string } | null {
  const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(form.date);
  const clock = /^(\d{1,2}):(\d{2})$/.exec(form.time);
  if (!day || !clock || !(form.lengthMinutes > 0)) return null;
  const start = new Date(Number(day[1]), Number(day[2]) - 1, Number(day[3]), Number(clock[1]), Number(clock[2]));
  if (Number.isNaN(start.getTime())) return null;
  const end = new Date(start.getTime() + form.lengthMinutes * 60000);
  return { starts_at: start.toISOString(), ends_at: end.toISOString() };
}

// ─── Wrap-up ─────────────────────────────────────────────────────

export interface WrapupLike {
  games: number;
  table_seconds: number;
  longest_game?: { seconds: number } | null;
  fastest_win?: { seconds: number; player_name: string; deck_name: string } | null;
  mvp?: { player_name: string; wins: number; games: number } | null;
  most_knockouts?: { player_name: string; count: number } | null;
  scoops: number;
  alt_wins: number;
  went_first_games: number;
  went_first_wins: number;
}

export interface WrapupHighlight {
  key: string;
  label: string;   // the panel title
  value: string;   // the big figure or name
  detail: string;  // the words that go with it
}

/** The wrap-up's headline panels, in order; ones with nothing to say are left out. */
export function wrapupHighlights(w: WrapupLike): WrapupHighlight[] {
  const out: WrapupHighlight[] = [
    { key: 'games', label: 'Games', value: String(w.games), detail: `${tableTimeLabel(w.table_seconds)} at the table` },
  ];
  if (w.mvp) out.push({ key: 'mvp', label: 'MVP', value: w.mvp.player_name, detail: `${w.mvp.wins} of ${w.mvp.games} won` });
  if (w.most_knockouts) {
    const n = w.most_knockouts.count;
    out.push({ key: 'knockouts', label: 'Most knockouts', value: w.most_knockouts.player_name, detail: `${n} knockout${n === 1 ? '' : 's'}` });
  }
  if (w.fastest_win) {
    out.push({ key: 'fastest', label: 'Fastest win', value: tableTimeLabel(w.fastest_win.seconds), detail: `${w.fastest_win.player_name} · ${w.fastest_win.deck_name}` });
  }
  if (w.longest_game) out.push({ key: 'longest', label: 'Longest game', value: tableTimeLabel(w.longest_game.seconds), detail: 'one game' });
  if (w.went_first_games) {
    out.push({ key: 'first', label: 'Went first', value: `${w.went_first_wins} of ${w.went_first_games}`, detail: 'won going first' });
  }
  if (w.scoops) out.push({ key: 'scoops', label: 'Scoops', value: String(w.scoops), detail: `scoop${w.scoops === 1 ? '' : 's'}` });
  if (w.alt_wins) out.push({ key: 'alt', label: 'Alt wins', value: String(w.alt_wins), detail: `alt win${w.alt_wins === 1 ? '' : 's'}` });
  return out;
}

/** "+18" / "−6" / "" for a player's Elo change across the night. */
export function eloChangeLabel(change: number | null | undefined): string {
  if (change == null) return '';
  const rounded = Math.round(change);
  if (rounded === 0) return '±0';
  return rounded > 0 ? `+${rounded}` : `−${Math.abs(rounded)}`;
}

// ─── The Events list ─────────────────────────────────────────────

export type NightOrEvent<N, E> = { kind: 'night'; key: string; night: N } | { kind: 'event'; key: string; event: E };

/** An event's day ("2026-12-04…") as a local midnight; null when it isn't a date. */
function eventDay(value: string | null | undefined): number | null {
  const found = /^(\d{4})-(\d{2})-(\d{2})/.exec(value ?? '');
  return found ? new Date(Number(found[1]), Number(found[2]) - 1, Number(found[3])).getTime() : null;
}

/**
 * The Events list: nights still to come or on now first (soonest first), then past nights and
 * events together, latest first. An event with no readable date keeps its place at the end.
 */
export function nightsAndEvents<N extends NightLike, E extends { id: string; event_date: string }>(
  nights: readonly N[],
  events: readonly E[],
): NightOrEvent<N, E>[] {
  const night = (n: N): NightOrEvent<N, E> => ({ kind: 'night', key: `night-${n.id}`, night: n });
  const ahead = nights.filter(isAhead).sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
  const rest = [
    ...nights.filter(n => !isAhead(n)).map(n => ({ at: Date.parse(n.starts_at), item: night(n) })),
    ...events.map(e => ({ at: eventDay(e.event_date) ?? -Infinity, item: { kind: 'event', key: `event-${e.id}`, event: e } as NightOrEvent<N, E> })),
  ].sort((a, b) => (b.at === a.at ? 0 : b.at > a.at ? 1 : -1));
  return [...ahead.map(night), ...rest.map(r => r.item)];
}
