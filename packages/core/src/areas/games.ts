import { formatTurnTime } from '../game/turns';
/**
 * Shared logic for the games and events screens, used by both the web and the native app:
 * the games list (filters, weeks, the words on a row), a game's page (placings, the date
 * figure), what an edit of a game sends, and an event's card, rounds, pods and standings.
 *
 * Everything here is pure and reads the API's shapes structurally, so the web's hand-typed
 * responses and the generated client's both fit.
 */
import { buildStory, type StoryMatch, type StoryStep } from '../match/story';
import type { CreateMatchRequest, EliminationDetail, Match, MatchPlayer } from '../types/match';

// ─── Days ───────────────────────────────────────────────────────

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * A match or event date as a calendar day on this device. The API sends "2026-12-04" (sometimes
 * with a time after it); `new Date("2026-12-04")` would read that as UTC midnight, which is the
 * day before across the Americas. Null when the value is not a date.
 */
export function parseDay(value: string | null | undefined): Date | null {
  const found = /^(\d{4})-(\d{2})-(\d{2})/.exec(value ?? '');
  if (!found) return null;
  const [year, month, day] = [Number(found[1]), Number(found[2]), Number(found[3])];
  const date = new Date(year, month - 1, day);
  // 2026-02-31 rolls over into March: not a date
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? date : null;
}

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/** The Monday that begins the date's week. */
export function startOfWeek(date: Date): Date {
  const sinceMonday = (date.getDay() + 6) % 7;
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() - sinceMonday);
}

/** Whole days from `a` to `b`; an hour gained or lost to daylight saving does not count. */
function daysBetween(a: Date, b: Date): number {
  return Math.round((startOfDay(b).getTime() - startOfDay(a).getTime()) / DAY_MS);
}

function dayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** "Dec 4" */
export function monthDay(date: Date): string {
  return `${MONTHS[date.getMonth()]} ${date.getDate()}`;
}

/** "Friday" */
export function weekdayName(date: Date): string {
  return WEEKDAYS[date.getDay()];
}

/**
 * A game's length as the list and the game page write it: "42m", "1h 26m", "1h 04m", and
 * "45s" for one under a minute. Null when the length was not recorded.
 */
export function formatGameLength(seconds: number | null | undefined): string | null {
  if (seconds == null || !Number.isFinite(seconds) || seconds <= 0) return null;
  const whole = Math.floor(seconds);
  if (whole < 60) return `${whole}s`;
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  return hours > 0 ? `${hours}h ${String(minutes).padStart(2, '0')}m` : `${minutes}m`;
}

// ─── Games list ─────────────────────────────────────────────────

/** The parts of a match seat the games screens read. */
export interface GameSeat {
  player_id: string;
  player_name: string;
  deck_id?: string | null;
  deck_name?: string | null;
  commander_image_url?: string | null;
  is_winner?: boolean | null;
  /** Finishing place: 1 is the winner */
  elimination_order?: number | null;
  /** Time on their turns and how many, when the turn timers were on */
  turn_seconds?: number | null;
  turns?: number | null;
  eliminated_by_player_id?: string | null;
  /** "kill" or "scoop" */
  elimination_type?: string | null;
  elo_change?: number | null;
  elo_after?: number | null;
}

/** The parts of a match the games screens read. A game waiting to sync fits too. */
export interface Game<S extends GameSeat = GameSeat> {
  id?: string;
  players: readonly S[];
  winner_player_id?: string | null;
  winner_deck_id?: string | null;
  /** "2026-12-04" */
  match_date: string;
  duration_seconds?: number | null;
  /** 0-based index into `players` */
  first_player_position?: number | null;
}

/**
 * A seat as the match routes answer it: what was recorded, with the deck's current art and the
 * game's Elo change joined on. Both Elo fields are null for a game that was not rated.
 */
export interface RecordedSeat extends MatchPlayer {
  commander_image_url?: string | null;
  elo_change?: number | null;
  elo_after?: number | null;
}

/** A match as the match routes answer it. */
export interface RecordedGame extends Omit<Match, 'players'> {
  players: RecordedSeat[];
  pod_id?: string | null;
}

/** The seat that won, from the match's winner id, or failing that the seat marked as winner. */
export function gameWinner<S extends GameSeat>(game: Game<S>): S | null {
  const seats = game.players ?? [];
  return (
    seats.find((seat) => game.winner_player_id != null && seat.player_id === game.winner_player_id) ??
    seats.find((seat) => seat.is_winner) ??
    null
  );
}

/** Commander art for a game's thumb: the winner's first, then the rest in seat order. */
export function gameArts(game: Game): (string | null)[] {
  const winner = gameWinner(game);
  const seats = game.players ?? [];
  const ordered = winner ? [winner, ...seats.filter((seat) => seat !== winner)] : [...seats];
  return ordered.map((seat) => seat.commander_image_url ?? null);
}

/** `all`, `mine`, or a number: games with that many players. */
export type GameFilter = 'all' | 'mine' | number;

export interface GameFilterChip {
  filter: GameFilter;
  /** "All", "Mine", "4 players" */
  label: string;
}

/**
 * The filter chips for a list of games: All, Mine when the signed-in player is in any of them,
 * then one per table size that was played, smallest first. A filter that would choose nothing,
 * or everything, is not offered.
 */
export function gameFilterChips(games: readonly Game[], myId?: string | null): GameFilterChip[] {
  const chips: GameFilterChip[] = [{ filter: 'all', label: 'All' }];
  const mine = myId ? games.filter((game) => game.players.some((seat) => seat.player_id === myId)).length : 0;
  if (mine > 0 && mine < games.length) chips.push({ filter: 'mine', label: 'Mine' });
  const sizes = [...new Set(games.map((game) => game.players.length))].sort((a, b) => a - b);
  if (sizes.length > 1) {
    for (const size of sizes) chips.push({ filter: size, label: `${size} players` });
  }
  return chips;
}

export function filterGames<G extends Game>(games: readonly G[], filter: GameFilter, myId?: string | null): G[] {
  if (filter === 'all') return [...games];
  if (filter === 'mine') return games.filter((game) => myId != null && game.players.some((seat) => seat.player_id === myId));
  return games.filter((game) => game.players.length === filter);
}

export interface GameWeek<G> {
  /** The week's Monday as "2026-11-30", or "undated" */
  key: string;
  /** "This week", "Last week", "Nov 16 – 22", "Dec 29, 2025 – Jan 4" */
  label: string;
  games: G[];
}

/** The heading for the week that begins on `weekStart` (a Monday), seen from `today`. */
export function weekLabel(weekStart: Date, today: Date): string {
  const weeksAgo = Math.round(daysBetween(weekStart, startOfWeek(today)) / 7);
  if (weeksAgo === 0) return 'This week';
  if (weeksAgo === 1) return 'Last week';
  const end = new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + 6);
  const thisYear = today.getFullYear();
  // The year is written once, on the end of a week of another year; twice when the week spans two
  const startYear = weekStart.getFullYear() !== end.getFullYear() ? `, ${weekStart.getFullYear()}` : '';
  const endYear = startYear || end.getFullYear() !== thisYear ? `, ${end.getFullYear()}` : '';
  if (weekStart.getMonth() === end.getMonth()) {
    return `${MONTHS[weekStart.getMonth()]} ${weekStart.getDate()} – ${end.getDate()}${endYear}`;
  }
  return `${monthDay(weekStart)}${startYear} – ${monthDay(end)}${endYear}`;
}

/**
 * Games under week headings, weeks running Monday to Sunday. The games keep the order they
 * came in (the API sends the newest first), and so do the weeks.
 */
export function groupGamesByWeek<G extends { match_date: string }>(games: readonly G[], today: Date): GameWeek<G>[] {
  const weeks = new Map<string, GameWeek<G>>();
  for (const game of games) {
    const day = parseDay(game.match_date);
    const start = day ? startOfWeek(day) : null;
    const key = start ? dayKey(start) : 'undated';
    let week = weeks.get(key);
    if (!week) {
      week = { key, label: start ? weekLabel(start, today) : 'No date', games: [] };
      weeks.set(key, week);
    }
    week.games.push(game);
  }
  return [...weeks.values()];
}

/** The day on a game's row: the weekday ("Thu") for a game of this week, otherwise "Nov 27". */
export function gameDayLabel(matchDate: string, today: Date): string {
  const day = parseDay(matchDate);
  if (!day) return '';
  if (dayKey(startOfWeek(day)) === dayKey(startOfWeek(today))) return weekdayName(day).slice(0, 3);
  return monthDay(day);
}

// ─── A game's page ──────────────────────────────────────────────

export interface GamePlacing<S extends GameSeat = GameSeat> {
  seat: S;
  /** 1 for the winner; null for a player whose place was not recorded. */
  place: number | null;
}

function placeOf(seat: GameSeat): number | null {
  const order = seat.elimination_order;
  return typeof order === 'number' && Number.isInteger(order) && order >= 1 ? order : null;
}

/**
 * A game's seats in finishing order. The winner is first whatever the seats say; the rest
 * follow by recorded place, and players with no place keep their seat order at the end.
 */
export function gamePlacings<S extends GameSeat>(game: Game<S>): GamePlacing<S>[] {
  const winner = gameWinner(game);
  const rest = (game.players ?? [])
    .filter((seat) => seat !== winner)
    .map((seat, index) => ({ seat, index, place: placeOf(seat) }))
    .sort((a, b) => (a.place ?? Infinity) - (b.place ?? Infinity) || a.index - b.index)
    .map(({ seat, place }) => ({ seat, place }));
  return winner ? [{ seat: winner, place: 1 }, ...rest] : rest;
}

export interface GameDateFigure {
  /** "Dec 4" */
  value: string;
  /** "Friday", or "Friday, 2025" for a game of another year */
  label: string;
}

/** The date figure on a game's page: the day, with its weekday as the word under it. */
export function gameDateFigure(matchDate: string, today: Date): GameDateFigure | null {
  const day = parseDay(matchDate);
  if (!day) return null;
  const year = day.getFullYear() !== today.getFullYear() ? `, ${day.getFullYear()}` : '';
  return { value: monthDay(day), label: `${weekdayName(day)}${year}` };
}

/**
 * "How it went" for a game's page: the steps `buildStory` gives, or none when all they say is who
 * won. The head of the page already says that, so a game recorded with nothing but its winner
 * has no story section.
 */
export function gameStory(match: StoryMatch | null | undefined): StoryStep[] {
  const steps = buildStory(match);
  const onlyTheWinner = steps.length === 1 && steps[0].kind === 'win' && steps[0].knockouts === undefined;
  return onlyTheWinner ? [] : steps;
}

// ─── Editing a game ─────────────────────────────────────────────

export interface MatchEditForm {
  /** Who played what, in the order the form lists them. */
  pairs: readonly { player_id: string; deck_id: string }[];
  winner_player_id: string;
  /** "2026-12-04" */
  match_date: string;
}

/**
 * What an edit of a recorded game sends: only what changed.
 *
 * The server rebuilds every seat when it is sent the pairs, and a seat it rebuilds loses its
 * finishing place and how it went out unless they are sent along. So:
 * - a new date alone sends the date alone, and the seats are not touched;
 * - a change of deck sends the pairs in their recorded order, with the recorded places and
 *   knockouts beside them;
 * - a change of who played or who won sends the pairs without them: the recorded order is
 *   no longer the game that was played.
 * Returns an empty object when nothing changed.
 */
export function buildMatchEdit(match: Game, form: MatchEditForm): Partial<CreateMatchRequest> {
  const edit: Partial<CreateMatchRequest> = {};

  const recordedDate = (match.match_date ?? '').slice(0, 10);
  if (form.match_date && form.match_date !== recordedDate) edit.match_date = form.match_date;

  const before = match.players ?? [];
  const deckOf = new Map(form.pairs.map((pair) => [pair.player_id, pair.deck_id]));
  const samePlayers = before.length === deckOf.size && before.every((seat) => deckOf.has(seat.player_id));
  const sameDecks = samePlayers && before.every((seat) => deckOf.get(seat.player_id) === seat.deck_id);
  const sameWinner = gameWinner(match)?.player_id === form.winner_player_id;

  if (sameDecks && sameWinner) return edit;

  // Seats that stay keep their recorded order, so "went first" still points at the same player
  const kept = before.filter((seat) => deckOf.has(seat.player_id)).map((seat) => seat.player_id);
  const added = [...deckOf.keys()].filter((id) => !kept.includes(id));
  const order = [...kept, ...added];

  edit.player_deck_pairs = order.map((player_id) => ({ player_id, deck_id: deckOf.get(player_id)! }));
  edit.winner_player_id = form.winner_player_id;
  edit.winner_deck_id = deckOf.get(form.winner_player_id) ?? '';

  const first = match.first_player_position;
  if (typeof first === 'number' && before[first]) {
    const moved = order.indexOf(before[first].player_id);
    if (moved >= 0 && moved !== first) edit.first_player_position = moved;
  }

  if (samePlayers && sameWinner) {
    const orders: Record<string, number> = {};
    const details: Record<string, EliminationDetail> = {};
    for (const seat of before) {
      const place = placeOf(seat);
      if (place !== null) orders[seat.player_id] = place;
      const type = (seat.elimination_type ?? '').toLowerCase();
      if (type === 'scoop') {
        details[seat.player_id] = { elimination_type: 'scoop' };
      } else if (type === 'kill' || seat.eliminated_by_player_id) {
        details[seat.player_id] = {
          elimination_type: 'kill',
          ...(seat.eliminated_by_player_id ? { eliminated_by_player_id: seat.eliminated_by_player_id } : {}),
        };
      }
    }
    if (Object.keys(orders).length > 0) edit.elimination_orders = orders;
    if (Object.keys(details).length > 0) edit.elimination_details = details;
  }

  return edit;
}

// ─── Events ─────────────────────────────────────────────────────

export interface EventPlayerLike {
  player_id: string;
  player_name: string;
  /** A photo's address, or the player's letter when they have no photo */
  avatar?: string | null;
}

export interface EventDeckLike {
  deck_name?: string | null;
  commander_image_url?: string | null;
}

export interface EventPodLike {
  pod_index: number;
  player_ids: readonly string[];
  match_id?: string | null;
  /** "pending" | "in_progress" | "completed" */
  match_status: string;
  player_decks?: Readonly<Record<string, EventDeckLike>> | null;
}

export interface EventResultLike {
  player_id: string;
  total: number;
}

export interface EventRoundLike {
  round_number: number;
  pods: readonly EventPodLike[];
  results: readonly EventResultLike[];
}

export interface EventStandingLike {
  player_id: string;
  player_name: string;
  total_points: number;
  wins: number;
  /** Points earned in each round played, round 1 first */
  round_points: readonly number[];
}

export interface EventLike {
  name: string;
  /** "tournament" | "draft" */
  event_type: string;
  /** "setup" | "active" | "completed" | "cancelled" */
  status: string;
  custom_image?: string | null;
  round_count: number;
  current_round: number;
  players: readonly EventPlayerLike[];
  rounds: readonly EventRoundLike[];
  standings: readonly EventStandingLike[];
  draft_decks?: readonly { player_id: string; commander_image_url?: string | null }[] | null;
  /** "2026-12-14" */
  event_date: string;
}

/**
 * An event player's photo, or null when they have none. The API's `avatar` holds a picture's
 * address when there is one and otherwise the player's letter; a letter is not an image source.
 */
export function eventPlayerPhoto(avatar: string | null | undefined): string | null {
  const value = (avatar ?? '').trim();
  return /^(https?:\/\/|data:image\/|blob:|\/)/i.test(value) ? value : null;
}

/** The date block on an event's card: the day over the short month. */
export function eventDateBlock(eventDate: string): { day: string; month: string } | null {
  const day = parseDay(eventDate);
  return day ? { day: String(day.getDate()), month: MONTHS[day.getMonth()] } : null;
}

/** An event carries the live mark while it is being played. */
export function eventIsLive(event: Pick<EventLike, 'status'>): boolean {
  return event.status === 'active';
}

const isDraft = (event: Pick<EventLike, 'event_type'>) => event.event_type === 'draft';

/** "Pod 1", or "Match 1" in a draft, where a pod is two players. */
export function eventPodName(event: Pick<EventLike, 'event_type'>, podIndex: number): string {
  return `${isDraft(event) ? 'Match' : 'Pod'} ${podIndex + 1}`;
}

/** How many pods (draft: matches) each round of the event has. */
export function eventPodCount(event: Pick<EventLike, 'event_type' | 'players'>): number {
  return Math.ceil(event.players.length / (isDraft(event) ? 2 : 4));
}

/** The word for the figure on a standings row: points, or a draft's record. */
export function eventScoreWord(event: Pick<EventLike, 'event_type'>): string {
  return isDraft(event) ? 'Record' : 'Points';
}

export interface EventStandingRow {
  player_id: string;
  player_name: string;
  /** 1 is first */
  rank: number;
  points: number;
  /** What the row shows: the points, or a draft's record as "2–1" */
  score: string;
}

/**
 * An event's standings, best first; players level on points keep the order the event lists
 * them in. With `throughRound` they are the standings as they stood after that round.
 */
export function eventStandings(event: Pick<EventLike, 'event_type' | 'standings'>, throughRound?: number): EventStandingRow[] {
  const draft = isDraft(event);
  return event.standings
    .map((entry, index) => {
      const rounds = throughRound != null ? entry.round_points.slice(0, Math.max(0, throughRound)) : entry.round_points;
      const earned = rounds.reduce((sum, points) => sum + points, 0);
      const points = throughRound != null ? earned : entry.total_points;
      // A draft win is worth one point, so the points earned through a round are the wins
      const wins = throughRound != null ? earned : entry.wins;
      return { entry, index, points, score: draft ? `${wins}–${rounds.length - wins}` : String(points) };
    })
    .sort((a, b) => b.points - a.points || a.index - b.index)
    .map(({ entry, points, score }, index) => ({
      player_id: entry.player_id,
      player_name: entry.player_name,
      rank: index + 1,
      points,
      score,
    }));
}

/** The winner of a finished event: the top of its standings. Null until it is completed. */
export function eventChampion(event: Pick<EventLike, 'event_type' | 'standings' | 'status'>): EventStandingRow | null {
  return event.status === 'completed' ? (eventStandings(event)[0] ?? null) : null;
}

/** Who won a pod: the player its results give the most points. Null until the pod is completed. */
export function eventPodWinner(round: Pick<EventRoundLike, 'results'>, pod: EventPodLike): string | null {
  if (pod.match_status !== 'completed') return null;
  const results = round.results.filter((result) => pod.player_ids.includes(result.player_id));
  if (results.length === 0) return null;
  return results.reduce((best, result) => (result.total > best.total ? result : best), results[0]).player_id;
}

/**
 * The art of the deck a player brought to the event: the one they played most recently, or in
 * a draft the deck they registered. Null when they have not picked one yet.
 */
export function eventDeckArt(event: Pick<EventLike, 'rounds' | 'draft_decks'>, playerId: string): string | null {
  const rounds = [...event.rounds].sort((a, b) => b.round_number - a.round_number);
  for (const round of rounds) {
    for (const pod of round.pods) {
      const art = pod.player_decks?.[playerId]?.commander_image_url;
      if (art) return art;
    }
  }
  return event.draft_decks?.find((deck) => deck.player_id === playerId)?.commander_image_url || null;
}

export interface EventPodSeat {
  player_id: string;
  player_name: string;
  photo: string | null;
  /** Art of the deck played in this pod, when one was picked */
  art: string | null;
  deck_name: string | null;
  winner: boolean;
  /** The pod is over and this player did not win it */
  beaten: boolean;
}

/** A pod's seats as its tiles draw them. */
export function eventPodSeats(
  event: Pick<EventLike, 'players' | 'draft_decks'>,
  round: Pick<EventRoundLike, 'results'>,
  pod: EventPodLike,
): EventPodSeat[] {
  const winner = eventPodWinner(round, pod);
  return pod.player_ids.map((player_id) => {
    const player = event.players.find((candidate) => candidate.player_id === player_id);
    const deck = pod.player_decks?.[player_id];
    const drafted = event.draft_decks?.find((candidate) => candidate.player_id === player_id);
    return {
      player_id,
      player_name: player?.player_name ?? 'Unknown',
      photo: eventPlayerPhoto(player?.avatar),
      art: deck?.commander_image_url || drafted?.commander_image_url || null,
      deck_name: deck?.deck_name || null,
      winner: winner === player_id,
      beaten: winner != null && winner !== player_id,
    };
  });
}

/** What heads an event's card. */
export type EventCardArt =
  /** The picture the organiser gave the event */
  | { kind: 'image'; src: string }
  /** A finished event: the champion's deck */
  | { kind: 'champion'; src: string | null }
  /** The decks in the event, as rows of tiles */
  | { kind: 'mosaic'; rows: string[][] };

/** Up to eight tiles: one row up to four, otherwise two rows with the longer one on top. */
export function mosaicRows(arts: readonly string[]): string[][] {
  const tiles = [...new Set(arts)].slice(0, 8);
  if (tiles.length === 0) return [];
  if (tiles.length <= 4) return [tiles];
  const top = Math.ceil(tiles.length / 2);
  return [tiles.slice(0, top), tiles.slice(top)];
}

/**
 * The art on an event's card. `fallbackArt` gives a player's art when they have not played a
 * deck in the event yet (one of their own decks), so an event that has not started has a face.
 */
export function eventCardArt(event: EventLike, fallbackArt?: (playerId: string) => string | null | undefined): EventCardArt {
  if (event.custom_image) return { kind: 'image', src: event.custom_image };
  const artOf = (playerId: string) => eventDeckArt(event, playerId) ?? fallbackArt?.(playerId) ?? null;
  const champion = eventChampion(event);
  if (champion) return { kind: 'champion', src: artOf(champion.player_id) };
  const arts = event.players.map((player) => artOf(player.player_id)).filter((art): art is string => Boolean(art));
  return { kind: 'mosaic', rows: mosaicRows(arts) };
}

/** A round of the event, or its final standings (the crown). */
export type EventSegment = number | 'final';

export interface EventSegmentOption {
  value: EventSegment;
  /** A round that has not been seeded yet; the final standings of an event that is not over. */
  disabled: boolean;
}

type EventProgress = Pick<EventLike, 'status' | 'round_count' | 'current_round' | 'rounds'>;

/**
 * The segments on an event's page: its rounds, then the crown for the final standings. None
 * before the event starts.
 */
export function eventSegments(event: EventProgress): EventSegmentOption[] {
  if (event.status === 'setup') return [];
  const seeded = (round: number) =>
    round <= event.current_round && (event.rounds.find((candidate) => candidate.round_number === round)?.pods.length ?? 0) > 0;
  const rounds: EventSegmentOption[] = Array.from({ length: Math.max(0, event.round_count) }, (_, index) => ({
    value: index + 1,
    disabled: !seeded(index + 1),
  }));
  return [...rounds, { value: 'final', disabled: event.status !== 'completed' }];
}

/** The segment an event's page opens on: the final standings once it is over, else the round being played. */
export function eventDefaultSegment(event: EventProgress): EventSegment | null {
  const segments = eventSegments(event);
  if (segments.length === 0) return null;
  if (event.status === 'completed') return 'final';
  const open = segments.filter((segment) => !segment.disabled && segment.value !== 'final');
  return open.find((segment) => segment.value === event.current_round)?.value ?? open[open.length - 1]?.value ?? null;
}

/**
 * What the organiser can do next with a running event: seed the next round once every pod of
 * this one is in, or close the event after the last.
 */
export function eventNextStep(event: EventProgress): 'advance' | 'complete' | null {
  if (event.status !== 'active') return null;
  const round = event.rounds.find((candidate) => candidate.round_number === event.current_round);
  if (!round || round.pods.length === 0 || !round.pods.every((pod) => pod.match_status === 'completed')) return null;
  return event.current_round >= event.round_count ? 'complete' : 'advance';
}

export interface GameTurnRow<S extends GameSeat = GameSeat> {
  seat: S;
  /** "31:10" */
  time: string;
  /** "10 turns" */
  turns: string;
  /** Their time against the longest, 0 to 1, for the bar */
  share: number;
}

/** Turns: each player's time on their turns and how many, in finishing order. Empty without the turn timers. */
export function gameTurns<S extends GameSeat>(game: Game<S>): GameTurnRow<S>[] {
  const timed = gamePlacings(game).filter(({ seat }) => seat.turn_seconds != null);
  const longest = Math.max(1, ...timed.map(({ seat }) => seat.turn_seconds ?? 0));
  return timed.map(({ seat }) => {
    const seconds = seat.turn_seconds ?? 0;
    const turns = seat.turns ?? 0;
    return { seat, time: formatTurnTime(seconds), turns: `${turns} ${turns === 1 ? 'turn' : 'turns'}`, share: seconds / longest };
  });
}
