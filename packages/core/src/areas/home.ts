/**
 * Shared logic for the home screens, used by both the web and the native app: the stats strip's
 * cards, the podium, the last game, the games rows, the event card, the season line, and the
 * pod page's small helpers. Everything here takes the API's answers as they come and returns
 * what a screen draws; nothing fetches.
 *
 * Every area's module is exported from the package root side by side, so the names here say
 * whose they are (home…, pod…).
 */
import { seasonTag } from '../utils/seasonBadges';
import { seasonEndExclusive, seasonStartDate } from '../utils/seasonCalendar';

// ---------------------------------------------------------------------------
// Days and lengths
// ---------------------------------------------------------------------------

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

interface Day {
  year: number;
  month: number;
  day: number;
}

/** The calendar day at the head of "2026-12-04" or "2026-12-04T19:56:31"; null for anything else. */
function parseDay(value: string | null | undefined): Day | null {
  const found = /^(\d{4})-(\d{2})-(\d{2})/.exec(value ?? '');
  if (!found) return null;
  const [year, month, day] = [Number(found[1]), Number(found[2]), Number(found[3])];
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

const dayNumber = ({ year, month, day }: Day) => Math.round(Date.UTC(year, month - 1, day) / 86_400_000);

/**
 * Whole days from a date to `now`, counted on the device's calendar: a game dated yesterday is
 * 1 at any hour. Never negative. Null when the date can't be read.
 */
export function homeDaysSince(date: string | null | undefined, now: Date = new Date()): number | null {
  const day = parseDay(date);
  if (!day) return null;
  const today = dayNumber({ year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() });
  return Math.max(0, today - dayNumber(day));
}

/** How long ago, short: "today", "2d", "3w", "4mo", "2y". */
export function homeAgo(days: number): string {
  const whole = Math.max(0, Math.floor(days));
  if (whole === 0) return 'today';
  if (whole < 14) return `${whole}d`;
  if (whole < 63) return `${Math.floor(whole / 7)}w`;
  if (whole < 730) return `${Math.floor(whole / 30)}mo`;
  return `${Math.floor(whole / 365)}y`;
}

/** A game's day in a row: "Nov 27", with the year once it is not this one ("Nov 27, 2025"). */
export function homeDayLabel(date: string | null | undefined, now: Date = new Date()): string {
  const day = parseDay(date);
  if (!day) return '';
  const short = `${MONTHS[day.month - 1]} ${day.day}`;
  return day.year === now.getFullYear() ? short : `${short}, ${day.year}`;
}

/** The two lines of an event's date block: "14" over "Dec". */
export function homeDateBlock(date: string | null | undefined): { day: string; month: string } | null {
  const day = parseDay(date);
  return day ? { day: String(day.day), month: MONTHS[day.month - 1] } : null;
}

/** A game's length: "1h 26m", "58m". Null when it was not timed. */
export function homeGameLength(seconds: number | null | undefined): string | null {
  if (seconds == null || !Number.isFinite(seconds) || seconds <= 0) return null;
  const minutes = Math.max(1, Math.floor(seconds / 60));
  const hours = Math.floor(minutes / 60);
  return hours > 0 ? `${hours}h ${minutes % 60}m` : `${minutes}m`;
}

// ---------------------------------------------------------------------------
// Standings: the podium, the rows under it, the balance bars
// ---------------------------------------------------------------------------

/** The parts of a `/leaderboard/players` row home reads. */
export interface HomeStanding {
  player_id: string;
  player_name: string;
  picture?: string | null;
  custom_avatar?: string | null;
  wins: number;
  /** Has played enough games to be placed. */
  ranked: boolean;
  elo?: number | null;
  /** The change from their last rated game. */
  elo_change?: number | null;
}

/** A player's photo: their own, then their Google one. */
export function homeFace(person: { picture?: string | null; custom_avatar?: string | null } | null | undefined): string | null {
  return person?.custom_avatar || person?.picture || null;
}

/** The placed players, best first: the top three for the podium and everyone after them. */
export function homeStandings<T extends HomeStanding>(standings: readonly T[] | null | undefined): { podium: T[]; rest: T[] } {
  const placed = (standings ?? []).filter((entry) => entry.ranked);
  return { podium: placed.slice(0, 3), rest: placed.slice(3) };
}

/** The last change as a whole number, or null when there is none to show. */
export function homeLastChange(change: number | null | undefined): number | null {
  if (change == null || !Number.isFinite(change)) return null;
  const rounded = Math.round(change);
  return rounded === 0 ? null : rounded;
}

/** The balance card has room for this many bars. */
export const HOME_BALANCE_BARS = 8;

/**
 * The Pod balance card's bars: each winner's wins as a share of the most wins, tallest first.
 * Players without a win have no bar.
 */
export function homeBalanceBars(standings: readonly Pick<HomeStanding, 'wins'>[] | null | undefined, max: number = HOME_BALANCE_BARS): number[] {
  const wins = (standings ?? [])
    .map((entry) => entry.wins)
    .filter((count) => Number.isFinite(count) && count > 0)
    .sort((a, b) => b - a)
    .slice(0, Math.max(0, max));
  const top = wins[0];
  return top ? wins.map((count) => count / top) : [];
}

// ---------------------------------------------------------------------------
// The stats strip
// ---------------------------------------------------------------------------

/** The parts of `GET /leaderboard/stats` the strip reads. */
export interface HomeStats {
  total_games: number;
  last_game_date?: string | null;
  most_games_player?: {
    player_name: string;
    player_picture?: string | null;
    player_custom_avatar?: string | null;
    games_played: number;
  } | null;
  most_played_deck?: {
    deck_name: string;
    commander_image_url?: string | null;
    games_played: number;
  } | null;
  most_popular_color?: { color: string; percentage: number } | null;
  most_popular_identity?: { colors: string[]; name: string; count: number } | null;
  rising_star?: {
    player?: { player_id?: string; player_name: string; picture?: string | null; custom_avatar?: string | null } | null;
    elo_gain: number;
  } | null;
  pod_balance?: { score: number; status: string; unique_winners: number } | null;
}

/** A card's foot: plain words, or words around one part in bold (a number there counts up). */
export type HomePulseFoot = string | { before?: string; strong: string | number; after?: string };

interface PulseBase {
  /** Which of the seven cards this is. */
  key: 'games' | 'most-games' | 'most-played-deck' | 'pod-balance' | 'climbing' | 'top-colour' | 'top-identity';
  title: string;
  foot?: HomePulseFoot;
}

/** One card of the strip, in the shape both kits' pulse strips take. */
export type HomePulseCard =
  | (PulseBase & { kind: 'figure'; value: number })
  | (PulseBase & { kind: 'avatar'; name: string; src: string | null; value: number })
  | (PulseBase & { kind: 'art'; art: string | null; headline: string })
  | (PulseBase & { kind: 'balance'; bars: number[]; headline: string })
  | (PulseBase & { kind: 'climbing'; name: string; src: string | null; value: number })
  | (PulseBase & { kind: 'mana'; color: string; value: number; suffix: string })
  | (PulseBase & { kind: 'identity'; headline: string; colors: string[] });

const BALANCE_WORDS: Record<string, string> = { healthy: 'Even', uneven: 'Uneven', dominated: 'Dominated' };

/** The word on the Pod balance card for the API's status. */
export function homeBalanceWord(status: string | null | undefined): string {
  return BALANCE_WORDS[String(status ?? '').toLowerCase()] ?? String(status ?? '');
}

const COLOUR_WORDS: Record<string, string> = { W: 'white', U: 'blue', B: 'black', R: 'red', G: 'green', C: 'colourless' };

/** A mana letter as a word in a sentence: "blue". Empty for anything that is not a colour. */
export function homeColourWord(letter: string | null | undefined): string {
  return COLOUR_WORDS[String(letter ?? '').toUpperCase()] ?? '';
}

const plural = (count: number, one: string, many: string) => (count === 1 ? one : many);

/**
 * The strip's cards, in order: Games, Most games, Most played deck, Pod balance, Climbing,
 * Top colour, Top identity. A card whose data is missing is left out. `standings` is the
 * player leaderboard already loaded for the podium; the balance bars are drawn from its wins.
 */
export function buildHomePulse(
  stats: HomeStats | null | undefined,
  standings: readonly Pick<HomeStanding, 'wins'>[] | null | undefined = [],
  now: Date = new Date(),
): HomePulseCard[] {
  if (!stats) return [];
  const cards: HomePulseCard[] = [];

  if (stats.total_games > 0) {
    const days = homeDaysSince(stats.last_game_date, now);
    const foot: HomePulseFoot | undefined =
      days == null ? undefined : days === 0 ? { before: 'Last one ', strong: 'today' } : { before: 'Last one ', strong: homeAgo(days), after: ' ago' };
    cards.push({ key: 'games', kind: 'figure', title: 'Games', value: stats.total_games, foot });
  }

  const most = stats.most_games_player;
  if (most && most.games_played > 0) {
    cards.push({
      key: 'most-games',
      kind: 'avatar',
      title: 'Most games',
      name: most.player_name,
      src: most.player_custom_avatar || most.player_picture || null,
      value: most.games_played,
      foot: most.player_name,
    });
  }

  const deck = stats.most_played_deck;
  if (deck && deck.games_played > 0) {
    cards.push({
      key: 'most-played-deck',
      kind: 'art',
      title: 'Most played deck',
      art: deck.commander_image_url || null,
      headline: deck.deck_name,
      foot: { strong: deck.games_played, after: plural(deck.games_played, ' game', ' games') },
    });
  }

  const balance = stats.pod_balance;
  if (balance && balance.score > 0) {
    cards.push({
      key: 'pod-balance',
      kind: 'balance',
      title: 'Pod balance',
      bars: homeBalanceBars(standings),
      headline: homeBalanceWord(balance.status),
      foot: { before: 'Wins spread across ', strong: balance.unique_winners },
    });
  }

  const rising = stats.rising_star;
  if (rising?.player && rising.elo_gain > 0) {
    cards.push({
      key: 'climbing',
      kind: 'climbing',
      title: 'Climbing',
      name: rising.player.player_name,
      src: homeFace(rising.player),
      value: rising.elo_gain,
      // The API's window is the last 30 games, not days
      foot: `${rising.player.player_name}, last 30 games`,
    });
  }

  const colour = stats.most_popular_color;
  if (colour && homeColourWord(colour.color)) {
    cards.push({
      key: 'top-colour',
      kind: 'mana',
      title: 'Top colour',
      color: colour.color.toUpperCase(),
      value: colour.percentage,
      suffix: '%',
      foot: `of decks play ${homeColourWord(colour.color)}`,
    });
  }

  const identity = stats.most_popular_identity;
  if (identity && identity.count > 0) {
    cards.push({
      key: 'top-identity',
      kind: 'identity',
      title: 'Top identity',
      headline: identity.name,
      colors: identity.colors,
      foot: { strong: identity.count, after: plural(identity.count, ' deck', ' decks') },
    });
  }

  return cards;
}

// ---------------------------------------------------------------------------
// Games: the last game and the rows
// ---------------------------------------------------------------------------

/** A seat of a match response, with what home reads from it. */
export interface HomeSeat {
  player_id: string;
  player_name: string;
  deck_id?: string | null;
  deck_name?: string | null;
  commander_image_url?: string | null;
  /** Finishing place: 1 is the winner. */
  elimination_order?: number | null;
  is_winner?: boolean | null;
  eliminated_by_player_id?: string | null;
  /** "kill" or "scoop". */
  elimination_type?: string | null;
  elo_change?: number | null;
}

/** A match response, with what home reads from it. */
export interface HomeMatch<S extends HomeSeat = HomeSeat> {
  id?: string | null;
  players: readonly S[];
  winner_player_id?: string | null;
  match_date?: string | null;
  duration_seconds?: number | null;
}

function winnerOf<S extends HomeSeat>(match: HomeMatch<S>): S | null {
  const seats = match.players ?? [];
  return (
    seats.find((seat) => match.winner_player_id != null && seat.player_id === match.winner_player_id) ??
    seats.find((seat) => seat.is_winner) ??
    null
  );
}

type Exit = 'knockout' | 'scoop' | null;

function exitOf(seat: HomeSeat): Exit {
  const type = String(seat.elimination_type ?? '').toLowerCase();
  if (type === 'scoop') return 'scoop';
  if (type === 'kill' || seat.eliminated_by_player_id) return 'knockout';
  return null;
}

/**
 * How many players were knocked out in a game. Null when the game did not record how its
 * players went out, so that "0 knockouts" is only ever said of a game known to have none.
 */
export function homeKnockouts(match: HomeMatch | null | undefined): number | null {
  if (!match) return null;
  const winner = winnerOf(match);
  const others = (match.players ?? []).filter((seat) => seat !== winner);
  const exits = others.map(exitOf);
  const knockouts = exits.filter((exit) => exit === 'knockout').length;
  if (knockouts > 0) return knockouts;
  return others.length > 0 && exits.every((exit) => exit !== null) ? 0 : null;
}

/** "knockout" for one, "knockouts" otherwise: the word for the figure. */
export function homeKnockoutsWord(count: number): string {
  return plural(count, 'knockout', 'knockouts');
}

export interface HomeLastGame<S extends HomeSeat = HomeSeat> {
  id: string | null;
  /** The winner, drawn widest. Null for a match with none recorded. */
  winner: S | null;
  /** Everyone else, by finishing place, then as seated. */
  others: S[];
  /** The winner's Elo change, when the game was rated. */
  change: number | null;
  /** "1h 26m". Null when the game was not timed. */
  length: string | null;
  knockouts: number | null;
  /** "2d", "today". Empty when the match has no date. */
  ago: string;
}

/** The last game's strip and foot. */
export function homeLastGame<S extends HomeSeat>(match: HomeMatch<S> | null | undefined, now: Date = new Date()): HomeLastGame<S> | null {
  if (!match || !match.players?.length) return null;
  const winner = winnerOf(match);
  const place = (seat: S) => (typeof seat.elimination_order === 'number' && seat.elimination_order >= 1 ? seat.elimination_order : Infinity);
  const others = match.players
    .map((seat, index) => ({ seat, index }))
    .filter(({ seat }) => seat !== winner)
    .sort((a, b) => {
      const [first, second] = [place(a.seat), place(b.seat)];
      return first === second ? a.index - b.index : first - second;
    })
    .map(({ seat }) => seat);
  const days = homeDaysSince(match.match_date, now);
  return {
    id: match.id ?? null,
    winner,
    others,
    change: homeLastChange(winner?.elo_change),
    length: homeGameLength(match.duration_seconds),
    knockouts: homeKnockouts(match),
    ago: days == null ? '' : homeAgo(days),
  };
}

export interface HomeGameRow<S extends HomeSeat = HomeSeat> {
  id: string | null;
  winner: S | null;
  /** "Nov 27". */
  day: string;
  /** How many played. */
  players: number;
}

/** One game as a row: its winner and their deck, the day, how many played. */
export function homeGameRow<S extends HomeSeat>(match: HomeMatch<S>, now: Date = new Date()): HomeGameRow<S> {
  return {
    id: match.id ?? null,
    winner: winnerOf(match),
    day: homeDayLabel(match.match_date, now),
    players: match.players?.length ?? 0,
  };
}

// ---------------------------------------------------------------------------
// Decks
// ---------------------------------------------------------------------------

/** The placed decks at the head of the deck leaderboard, for the rail. */
export function homeTopDecks<T extends { ranked: boolean }>(decks: readonly T[] | null | undefined, count: number = 3): T[] {
  return (decks ?? []).filter((deck) => deck.ranked).slice(0, Math.max(0, count));
}

// ---------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------

/** The parts of an event home reads. */
export interface HomeEvent {
  id: string;
  name: string;
  /** "setup", "active", "completed" or "cancelled". */
  status: string;
  event_date?: string | null;
  custom_image?: string | null;
  players?: readonly { player_id: string; player_name: string }[] | null;
  rounds?: readonly { pods?: readonly { player_decks?: Record<string, { commander_image_url?: string | null } | null> | null }[] | null }[] | null;
  standings?: readonly { player_id: string; player_name: string }[] | null;
}

/**
 * The events home shows for a season choice: only those dated inside the chosen season (the
 * current one when `selected` is "current"), every event for "all". An event without a date
 * cannot be placed, so it stays. Season edges follow the season calendar.
 */
export function homeSeasonEvents<E extends HomeEvent>(
  events: readonly E[] | null | undefined,
  selected: 'current' | 'all' | number,
  currentSeason: number | null | undefined,
): E[] {
  const all = [...(events ?? [])];
  if (selected === 'all') return all;
  const season = selected === 'current' ? currentSeason : selected;
  if (season == null || !Number.isFinite(season)) return all;
  const start = seasonStartDate(season);
  const end = seasonEndExclusive(season);
  return all.filter((event) => {
    const day = (event.event_date ?? '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return true;
    return (start == null || day >= start) && day < end;
  });
}

/** `live`: being played now. `next`: set up and not started. `last`: the most recent one finished. */
export type HomeEventState = 'live' | 'next' | 'last';

const byDate = (direction: 1 | -1) => (a: HomeEvent, b: HomeEvent) =>
  direction * String(a.event_date ?? '').localeCompare(String(b.event_date ?? ''));

/**
 * The event home shows: the live one, otherwise the next one coming, otherwise the last one
 * finished. Null when the pod has no events (cancelled ones do not count).
 */
export function pickHomeEvent<E extends HomeEvent>(events: readonly E[] | null | undefined): { event: E; state: HomeEventState } | null {
  const all = events ?? [];
  const live = all.filter((event) => event.status === 'active').sort(byDate(1))[0];
  if (live) return { event: live, state: 'live' };
  const next = all.filter((event) => event.status === 'setup').sort(byDate(1))[0];
  if (next) return { event: next, state: 'next' };
  const last = all.filter((event) => event.status === 'completed').sort(byDate(-1))[0];
  return last ? { event: last, state: 'last' } : null;
}

/** The mosaic has four tiles. */
export const HOME_EVENT_ART = 4;

/**
 * Art for an event's card: the decks played in it, latest round first, and then, while there
 * is room, the best deck of each player in it from the deck leaderboard (which is how an
 * event that has not started gets its art), then their other decks. No picture twice.
 */
export function homeEventArt(
  event: HomeEvent,
  decks: readonly { player_id: string; commander_image_url?: string | null }[] | null | undefined = [],
  max: number = HOME_EVENT_ART,
): string[] {
  const art: string[] = [];
  const add = (url: string | null | undefined) => {
    if (url && art.length < max && !art.includes(url)) art.push(url);
  };
  for (const round of [...(event.rounds ?? [])].reverse()) {
    for (const pod of round.pods ?? []) {
      for (const deck of Object.values(pod.player_decks ?? {})) add(deck?.commander_image_url);
    }
  }
  const playing = new Set((event.players ?? []).map((player) => player.player_id));
  const seen = new Set<string>();
  for (const deck of decks ?? []) {
    if (!playing.has(deck.player_id) || seen.has(deck.player_id)) continue;
    seen.add(deck.player_id);
    add(deck.commander_image_url);
  }
  for (const deck of decks ?? []) {
    if (playing.has(deck.player_id)) add(deck.commander_image_url);
  }
  return art;
}

/** Who won a finished event: the head of its standings. */
export function homeEventChampion(event: HomeEvent): string | null {
  return event.status === 'completed' ? (event.standings?.[0]?.player_name ?? null) : null;
}

// ---------------------------------------------------------------------------
// The season line under the pod's name
// ---------------------------------------------------------------------------

export interface HomeSeason {
  number: number;
  start: string;
  /** Its last day, inclusive. */
  end: string;
  days_remaining: number;
}

/** How far through a season today is, 0 to 1. */
function seasonProgress(season: HomeSeason): number {
  const start = parseDay(season.start);
  const end = parseDay(season.end);
  if (!start || !end) return 0;
  const total = dayNumber(end) - dayNumber(start) + 1;
  if (total <= 0) return 0;
  return Math.min(1, Math.max(0, (total - season.days_remaining) / total));
}

export interface HomeSeasonLine {
  /** "S1", "F", "All time". */
  name: string;
  /** 0 to 1. A finished season, and all time, are full. */
  progress: number;
  /** "26d". Null when nothing is left to count down. */
  left: string | null;
  /** How many days `left` stands for, to say aloud. */
  daysLeft: number | null;
}

/**
 * The season line for what the stats are scoped to: the current season with its days left, a
 * past season as a full bar, or all time. Null before the seasons have loaded.
 */
export function homeSeasonLine(
  selected: 'current' | 'all' | number,
  current: HomeSeason | null | undefined,
  seasons: readonly HomeSeason[] = [],
): HomeSeasonLine | null {
  if (selected === 'all') return { name: 'All time', progress: 1, left: null, daysLeft: null };
  const isCurrent = selected === 'current' || selected === current?.number;
  const season = isCurrent ? current : seasons.find((one) => one.number === selected);
  if (!season) return null;
  if (isCurrent) {
    return { name: seasonTag(season.number), progress: seasonProgress(season), left: `${season.days_remaining}d`, daysLeft: season.days_remaining };
  }
  return { name: seasonTag(season.number), progress: 1, left: null, daysLeft: null };
}

// ---------------------------------------------------------------------------
// Pods
// ---------------------------------------------------------------------------

/** "6 players", "1 player". */
export function podPlayersLabel(count: number): string {
  return `${count} ${plural(count, 'player', 'players')}`;
}

/**
 * An invite code as it is typed: capitals, and the hyphen after the third character once
 * there is a fourth ("ktr492" becomes "KTR-492"). Nothing is cut off; the server ignores
 * case and punctuation anyway.
 */
/** The letters and digits in a pod's invite code ("KTR-492" has 6) */
export const INVITE_CODE_LENGTH = 6;

export function formatInviteCode(raw: string | null | undefined): string {
  const clean = String(raw ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  return clean.length > 3 ? `${clean.slice(0, 3)}-${clean.slice(3)}` : clean;
}

/** What Share sends for a pod's invite code. */
export function inviteShareText(podName: string, code: string): string {
  return `Join ${podName} on PodPal with invite code ${code}`;
}

/** The address that joins a pod: what the QR code holds, and the link Share sends. `site` is the website's origin. */
export function joinLink(site: string, code: string): string {
  return `${site.replace(/\/+$/, '')}/join/${encodeURIComponent(code)}`;
}

/** A pod member, as `/pods/{id}/members` gives them. */
export interface HomePodMember {
  player_id: string;
  is_creator?: boolean | null;
  is_admin?: boolean | null;
}

/** The word under a member's name in pod management. */
export function podMemberRole(member: HomePodMember): 'Creator' | 'Admin' | null {
  if (member.is_creator) return 'Creator';
  return member.is_admin ? 'Admin' : null;
}

/** Whether an admin can promote, demote or remove this member: anyone but themselves and the pod's creator. */
export function canManagePodMember(member: HomePodMember, myId: string | null | undefined, iAmAdmin: boolean): boolean {
  return iAmAdmin && !member.is_creator && member.player_id !== myId;
}
