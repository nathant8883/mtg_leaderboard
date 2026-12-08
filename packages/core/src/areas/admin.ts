/**
 * Shared logic for the admin screens (superusers, opened from Me), used by both the web and
 * the native app: the Games, Decks, Players and Pods tabs, and the edit-game screen, where a
 * game is edited as its story.
 *
 * The edit-game screen keeps a `GameDraft` and saves it whole: the update endpoint rebuilds
 * every seat from the request, so `buildGameSave` always sends the seats, the winner, who went
 * first, the knockout order and how each player went out. Nothing is left for the server to
 * guess.
 *
 * Everything here is pure and reads the API's shapes structurally.
 */
import { gameWinner, monthDay, parseDay, type Game, type GameSeat } from './games';

// ─── The edit-game draft ────────────────────────────────────────

/** How a player went out: knocked out by someone (null when who was not recorded), or scooped. */
export type AdminOut = { type: 'kill'; by: string | null } | { type: 'scoop' } | null;

export interface AdminSeat {
  player_id: string;
  player_name: string;
  deck_id: string;
  deck_name: string;
  commander_image_url?: string | null;
  /** The deck's owner when the player borrowed it */
  borrowed_from_player_id: string | null;
  borrowed_from_player_name: string | null;
}

export interface GameDraft {
  /** Null for a new game */
  id: string | null;
  /** "2026-12-04" */
  match_date: string;
  duration_seconds: number | null;
  pod_id: string | null;
  /** In seat order: seat 1 first */
  seats: AdminSeat[];
  first_player_id: string | null;
  /** Everyone at the table in the order they went out; the last one standing is the winner. */
  finish: string[];
  /**
   * Whether `finish` is the order they really went out in. A game that recorded only its winner
   * lists the rest in seat order until someone drags them, and that made-up order is not saved.
   */
  order_known: boolean;
  /** The places recorded for a game whose order is not known, kept as they were. */
  recorded_places: Record<string, number>;
  out: Record<string, AdminOut>;
  alt_win: boolean;
}

/** A recorded seat as the match routes answer it. */
export interface AdminGameSeat extends GameSeat {
  deck_id?: string | null;
  deck_name?: string | null;
  borrowed_from_player_id?: string | null;
  borrowed_from_player_name?: string | null;
  is_alt_win?: boolean | null;
}

export interface AdminGame extends Game<AdminGameSeat> {
  id?: string;
  pod_id?: string | null;
  event_id?: string | null;
  created_at?: string | null;
}

function placeOf(seat: GameSeat): number | null {
  const order = seat.elimination_order;
  return typeof order === 'number' && Number.isInteger(order) && order >= 1 ? order : null;
}

function outOf(seat: AdminGameSeat): AdminOut {
  const type = (seat.elimination_type ?? '').toLowerCase();
  if (type === 'scoop') return { type: 'scoop' };
  if (type === 'kill' || seat.eliminated_by_player_id) return { type: 'kill', by: seat.eliminated_by_player_id ?? null };
  return null;
}

/** The draft for a recorded game. */
export function gameDraftFrom(game: AdminGame): GameDraft {
  const seats: AdminSeat[] = (game.players ?? []).map((seat) => ({
    player_id: seat.player_id,
    player_name: seat.player_name,
    deck_id: seat.deck_id ?? '',
    deck_name: seat.deck_name ?? '',
    commander_image_url: seat.commander_image_url ?? null,
    borrowed_from_player_id: seat.borrowed_from_player_id ?? null,
    borrowed_from_player_name: seat.borrowed_from_player_name ?? null,
  }));
  const winner = gameWinner(game);
  const losers = (game.players ?? []).filter((seat) => seat.player_id !== winner?.player_id);
  // Known when every player but the winner has a place, and no two share one
  const places = losers.map(placeOf);
  const orderKnown = losers.length > 0 && places.every((p) => p !== null && p > 1) && new Set(places).size === places.length;
  const ordered = orderKnown ? [...losers].sort((a, b) => placeOf(b)! - placeOf(a)!) : losers;
  const finish = [...ordered.map((seat) => seat.player_id), ...(winner ? [winner.player_id] : [])];

  const recorded: Record<string, number> = {};
  for (const seat of game.players ?? []) {
    const place = placeOf(seat);
    if (place !== null) recorded[seat.player_id] = place;
  }
  const out: Record<string, AdminOut> = {};
  for (const seat of losers) out[seat.player_id] = outOf(seat);

  const first = game.first_player_position;
  return {
    id: game.id ?? null,
    match_date: (game.match_date ?? '').slice(0, 10),
    duration_seconds: game.duration_seconds ?? null,
    pod_id: game.pod_id ?? null,
    seats,
    first_player_id: typeof first === 'number' && first >= 0 ? (seats[first]?.player_id ?? null) : null,
    finish,
    order_known: orderKnown || losers.length === 0,
    recorded_places: recorded,
    out,
    alt_win: Boolean(winner?.is_alt_win),
  };
}

/** The draft for a new game: no seats yet, today's date. */
export function newGameDraft(matchDate: string, podId: string | null): GameDraft {
  return {
    id: null,
    match_date: matchDate,
    duration_seconds: null,
    pod_id: podId,
    seats: [],
    first_player_id: null,
    finish: [],
    order_known: true,
    recorded_places: {},
    out: {},
    alt_win: false,
  };
}

/** The winner's player id: the last one standing. */
export function draftWinnerId(draft: GameDraft): string | null {
  return draft.finish.length > 0 ? draft.finish[draft.finish.length - 1] : null;
}

function forgetPlayer(out: Record<string, AdminOut>, playerId: string): Record<string, AdminOut> {
  const next: Record<string, AdminOut> = {};
  for (const [id, how] of Object.entries(out)) {
    if (id === playerId) continue;
    next[id] = how?.type === 'kill' && how.by === playerId ? { type: 'kill', by: null } : how;
  }
  return next;
}

/**
 * Puts a player and deck in a seat. A new player in the seat takes the place of the one who
 * sat there: their place in the story, how they went out, and going first. A new player who
 * is already in another seat is not seated twice: the two swap seats.
 */
export function setDraftSeat(draft: GameDraft, index: number, seat: AdminSeat): GameDraft {
  const old = draft.seats[index];
  if (!old) return draft;
  const seats = [...draft.seats];
  if (old.player_id === seat.player_id) {
    seats[index] = seat;
    return { ...draft, seats };
  }
  const already = seats.findIndex((s) => s.player_id === seat.player_id);
  if (already >= 0) {
    // Swap the two seats: everyone keeps their own story
    seats[already] = old;
    seats[index] = seat;
    return { ...draft, seats };
  }
  seats[index] = seat;
  const swap = (id: string) => (id === old.player_id ? seat.player_id : id);
  const out: Record<string, AdminOut> = {};
  for (const [id, how] of Object.entries(draft.out)) {
    const key = swap(id);
    if (how?.type === 'kill') {
      const by = how.by === null ? null : swap(how.by);
      out[key] = { type: 'kill', by: by === key ? null : by };
    } else {
      out[key] = how;
    }
  }
  const recorded: Record<string, number> = {};
  for (const [id, place] of Object.entries(draft.recorded_places)) recorded[swap(id)] = place;
  return {
    ...draft,
    seats,
    finish: draft.finish.map(swap),
    out,
    recorded_places: recorded,
    first_player_id: draft.first_player_id === old.player_id ? seat.player_id : draft.first_player_id,
  };
}

/** Adds a player to the table. They are listed as the first one out until someone drags them. */
export function addDraftSeat(draft: GameDraft, seat: AdminSeat): GameDraft {
  if (draft.seats.some((s) => s.player_id === seat.player_id)) return draft;
  const first = draft.finish.length === 0;
  return {
    ...draft,
    seats: [...draft.seats, seat],
    // The first player at a new table stands last: the winner until someone else is
    finish: first ? [seat.player_id] : [seat.player_id, ...draft.finish],
    out: first ? draft.out : { ...draft.out, [seat.player_id]: null },
  };
}

/** Takes a player out of the game, and out of everyone else's story. */
export function removeDraftSeat(draft: GameDraft, index: number): GameDraft {
  const gone = draft.seats[index];
  if (!gone) return draft;
  const wasWinner = draftWinnerId(draft) === gone.player_id;
  const { [gone.player_id]: _place, ...recorded } = draft.recorded_places;
  const finish = draft.finish.filter((id) => id !== gone.player_id);
  const out = forgetPlayer(draft.out, gone.player_id);
  // A new winner did not go out
  const winner = finish[finish.length - 1];
  if (winner !== undefined) delete out[winner];
  return {
    ...draft,
    seats: draft.seats.filter((_, i) => i !== index),
    finish,
    out,
    recorded_places: recorded,
    first_player_id: draft.first_player_id === gone.player_id ? null : draft.first_player_id,
    alt_win: wasWinner ? false : draft.alt_win,
  };
}

/**
 * Moves a player in the story (from and to are indexes into `finish`). Dropping someone in the
 * last place makes them the winner: the old winner goes out, by an unknown hand, and an alt
 * win goes with the old winner.
 */
export function moveDraftFinish(draft: GameDraft, from: number, to: number): GameDraft {
  if (from === to || from < 0 || to < 0 || from >= draft.finish.length || to >= draft.finish.length) return draft;
  const before = draftWinnerId(draft);
  const finish = [...draft.finish];
  const [moved] = finish.splice(from, 1);
  finish.splice(to, 0, moved);
  const after = finish[finish.length - 1];
  const out = { ...draft.out };
  if (after !== before) {
    delete out[after];
    if (before !== null) out[before] = null;
  }
  return { ...draft, finish, order_known: true, out, alt_win: after === before ? draft.alt_win : false };
}

/** Sets how a player went out; picking what is already picked clears it. */
export function setDraftOut(draft: GameDraft, playerId: string, how: AdminOut): GameDraft {
  if (playerId === draftWinnerId(draft)) return draft;
  const now = draft.out[playerId] ?? null;
  const same = now !== null && how !== null && now.type === how.type && (now.type === 'scoop' || (how.type === 'kill' && now.by === how.by));
  return { ...draft, out: { ...draft.out, [playerId]: same ? null : how } };
}

/** Sets who went first; picking them again clears it. */
export function setDraftFirst(draft: GameDraft, playerId: string): GameDraft {
  return { ...draft, first_player_id: draft.first_player_id === playerId ? null : playerId };
}

export interface DraftStoryRow {
  seat: AdminSeat;
  /** 1 for the winner; null when the order is not known */
  place: number | null;
  isWinner: boolean;
  out: AdminOut;
  /** The players who could have knocked this one out: everyone else at the table */
  others: AdminSeat[];
}

/** The rows of "How it went", first out first and the winner last. */
export function draftStory(draft: GameDraft): DraftStoryRow[] {
  const seatOf = new Map(draft.seats.map((seat) => [seat.player_id, seat]));
  const count = draft.finish.length;
  const winner = draftWinnerId(draft);
  return draft.finish.flatMap((id, index) => {
    const seat = seatOf.get(id);
    if (!seat) return [];
    const isWinner = id === winner;
    const place = isWinner ? 1 : draft.order_known ? count - index : (draft.recorded_places[id] ?? null);
    return [{
      seat,
      place,
      isWinner,
      out: isWinner ? null : (draft.out[id] ?? null),
      others: draft.seats.filter((s) => s.player_id !== id),
    }];
  });
}

/** Whether the draft can be saved: two or more players, each with a deck, and a winner. */
export function draftReady(draft: GameDraft): boolean {
  return draft.seats.length >= 2 && draft.seats.every((seat) => Boolean(seat.deck_id)) && draftWinnerId(draft) !== null && Boolean(draft.match_date);
}

export type GameSaveSeat = {
  player_id: string;
  deck_id: string;
  borrowed_from_player_id: string | null;
  is_alt_win: boolean;
};

export type GameSave = {
  player_deck_pairs: GameSaveSeat[];
  winner_player_id: string;
  winner_deck_id: string;
  match_date: string;
  duration_seconds?: number;
  /** -1 when nobody is marked as going first */
  first_player_position: number;
  elimination_orders: Record<string, number>;
  elimination_details: Record<string, { elimination_type: 'kill' | 'scoop'; eliminated_by_player_id?: string }>;
  pod_id?: string;
};

/**
 * The whole story of a game, as the create and update endpoints take it. Every seat goes with
 * its deck, borrow and alt win mark, the knockout order and how each player went out, so an
 * edit never loses what it did not touch.
 */
export function buildGameSave(draft: GameDraft): GameSave {
  const winner = draftWinnerId(draft) ?? '';
  const winnerSeat = draft.seats.find((seat) => seat.player_id === winner);
  const seated = new Set(draft.seats.map((seat) => seat.player_id));

  const orders: Record<string, number> = {};
  if (draft.order_known) {
    draft.finish.forEach((id, index) => {
      orders[id] = draft.finish.length - index;
    });
  } else {
    for (const [id, place] of Object.entries(draft.recorded_places)) {
      if (seated.has(id) && id !== winner && place !== 1) orders[id] = place;
    }
    if (winner) orders[winner] = 1;
  }

  const details: GameSave['elimination_details'] = {};
  for (const id of draft.finish) {
    if (id === winner) continue;
    const how = draft.out[id];
    if (how?.type === 'scoop') details[id] = { elimination_type: 'scoop' };
    else if (how?.type === 'kill') {
      details[id] = {
        elimination_type: 'kill',
        ...(how.by && seated.has(how.by) && how.by !== id ? { eliminated_by_player_id: how.by } : {}),
      };
    }
  }

  const first = draft.first_player_id ? draft.seats.findIndex((seat) => seat.player_id === draft.first_player_id) : -1;
  return {
    player_deck_pairs: draft.seats.map((seat) => ({
      player_id: seat.player_id,
      deck_id: seat.deck_id,
      borrowed_from_player_id: seat.borrowed_from_player_id,
      is_alt_win: seat.player_id === winner && draft.alt_win,
    })),
    winner_player_id: winner,
    winner_deck_id: winnerSeat?.deck_id ?? '',
    match_date: draft.match_date,
    ...(draft.duration_seconds != null && draft.duration_seconds > 0 ? { duration_seconds: Math.round(draft.duration_seconds) } : {}),
    first_player_position: first,
    elimination_orders: orders,
    elimination_details: details,
    ...(draft.pod_id ? { pod_id: draft.pod_id } : {}),
  };
}

// ─── Lengths and days ───────────────────────────────────────────

/** "Thu Dec 4": the day on a game's row in the admin list */
export function adminGameDay(matchDate: string): string {
  const day = parseDay(matchDate);
  return day ? `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][day.getDay()]} ${monthDay(day)}` : '';
}

/** "Thu, Dec 4": the date on the edit-game screen */
export function adminDateLabel(matchDate: string): string {
  const day = parseDay(matchDate);
  return day ? `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][day.getDay()]}, ${monthDay(day)}` : '';
}

/** A game's length as hours and minutes, for the length picker. */
export function lengthParts(seconds: number | null): { hours: number; minutes: number } {
  // Floored, as formatGameLength writes it: 1h 26m 40s is 1h 26m
  const whole = Math.max(0, Math.floor((seconds ?? 0) / 60));
  return { hours: Math.floor(whole / 60), minutes: whole % 60 };
}

export function lengthSeconds(hours: number, minutes: number): number | null {
  const total = (Math.max(0, Math.floor(hours)) * 60 + Math.max(0, Math.floor(minutes))) * 60;
  return total > 0 ? total : null;
}

// ─── The tabs ───────────────────────────────────────────────────

export type AdminTab = 'games' | 'decks' | 'players' | 'pods';

export const ADMIN_TABS: readonly { value: AdminTab; label: string }[] = [
  { value: 'games', label: 'Games' },
  { value: 'decks', label: 'Decks' },
  { value: 'players', label: 'Players' },
  { value: 'pods', label: 'Pods' },
];

function matches(query: string, ...texts: (string | null | undefined)[]): boolean {
  const q = query.trim().toLowerCase();
  return q === '' || texts.some((text) => (text ?? '').toLowerCase().includes(q));
}

/** "1 game", "41 games" */
export function countLabel(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? '' : 's'}`;
}

// Games

/** All pods, one pod by id, or the games played at events. */
export type AdminGameFilter = 'all' | 'events' | { pod: string };

export interface AdminChip<F> {
  filter: F;
  label: string;
}

export function adminGameChips(pods: readonly { id?: string | null; name: string }[], games: readonly AdminGame[]): AdminChip<AdminGameFilter>[] {
  const chips: AdminChip<AdminGameFilter>[] = [{ filter: 'all', label: 'All pods' }];
  for (const pod of pods) if (pod.id) chips.push({ filter: { pod: pod.id }, label: pod.name });
  if (games.some((game) => game.event_id)) chips.push({ filter: 'events', label: 'Events' });
  return chips;
}

export function sameGameFilter(a: AdminGameFilter, b: AdminGameFilter): boolean {
  return typeof a === 'string' || typeof b === 'string' ? a === b : a.pod === b.pod;
}

/** Games from several pods as one list, newest first, each game once. */
export function mergeGames<G extends AdminGame>(lists: readonly (readonly G[])[]): G[] {
  const seen = new Set<string>();
  const all: G[] = [];
  for (const list of lists) {
    for (const game of list) {
      const key = game.id ?? `${game.match_date}-${game.created_at}`;
      if (seen.has(key)) continue;
      seen.add(key);
      all.push(game);
    }
  }
  return all.sort((a, b) => (b.match_date ?? '').localeCompare(a.match_date ?? '') || (b.created_at ?? '').localeCompare(a.created_at ?? ''));
}

/** The games played from `start` to `end` (`YYYY-MM-DD` days, both in), or every game without them. */
export function adminGamesIn<G extends AdminGame>(games: readonly G[], start?: string | null, end?: string | null): G[] {
  return games.filter((game) => {
    const day = (game.match_date ?? '').slice(0, 10);
    return (!start || day >= start.slice(0, 10)) && (!end || day <= end.slice(0, 10));
  });
}

/** Whether a page of games (newest first) reaches back before `start`, so no later page is wanted. */
export function reachesBefore(page: readonly { match_date?: string | null }[], start?: string | null): boolean {
  const last = page[page.length - 1]?.match_date;
  return Boolean(start && last && last.slice(0, 10) < start.slice(0, 10));
}

/** The games a chip and the search leave: a search finds players, decks and commanders. */
export function filterAdminGames<G extends AdminGame>(games: readonly G[], filter: AdminGameFilter, query: string): G[] {
  return games.filter((game) => {
    if (filter === 'events' && !game.event_id) return false;
    if (typeof filter === 'object' && game.pod_id !== filter.pod) return false;
    return game.players.some((seat) => matches(query, seat.player_name, seat.deck_name));
  });
}

// Decks

export interface AdminDeck {
  id?: string | null;
  name: string;
  player_id: string;
  commander: string;
  commander_image_url?: string | null;
  colors?: readonly string[] | null;
  disabled?: boolean | null;
}

export interface AdminDeckRow<D extends AdminDeck> {
  deck: D;
  owner: string;
  /** "Jess · Teysa Karlov" */
  sub: string;
  games: number;
}

export interface AdminDeckGroup<D extends AdminDeck> {
  key: 'active' | 'retired';
  label: string;
  rows: AdminDeckRow<D>[];
}

/** Everyone, then each owner of a deck by name. */
export function adminDeckChips(decks: readonly AdminDeck[], players: readonly { id?: string | null; name: string }[]): AdminChip<string>[] {
  const owners = new Set(decks.map((deck) => deck.player_id));
  return [
    { filter: 'all', label: 'Everyone' },
    ...players
      .filter((player) => player.id && owners.has(player.id))
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((player) => ({ filter: player.id!, label: player.name })),
  ];
}

/** Active and retired decks, the most played first. An empty group is left out. */
export function adminDeckGroups<D extends AdminDeck>(
  decks: readonly D[],
  players: readonly { id?: string | null; name: string }[],
  gameCounts: Readonly<Record<string, number>>,
  owner: string,
  query: string,
): AdminDeckGroup<D>[] {
  const names = new Map(players.map((player) => [player.id, player.name]));
  const rows = decks
    .filter((deck) => owner === 'all' || deck.player_id === owner)
    .map((deck) => {
      const ownerName = names.get(deck.player_id) ?? '';
      return { deck, owner: ownerName, sub: [ownerName, deck.commander].filter(Boolean).join(' · '), games: gameCounts[deck.id ?? ''] ?? 0 };
    })
    .filter((row) => matches(query, row.deck.name, row.deck.commander, row.owner))
    .sort((a, b) => b.games - a.games || a.deck.name.localeCompare(b.deck.name));
  const groups: AdminDeckGroup<D>[] = [
    { key: 'active', label: 'Active', rows: rows.filter((row) => !row.deck.disabled) },
    { key: 'retired', label: 'Retired', rows: rows.filter((row) => row.deck.disabled) },
  ];
  return groups.filter((group) => group.rows.length > 0);
}

export interface DeckFigures {
  games: number;
  wins: number;
  /** "18%", or "–" before a first game */
  winRate: string;
}

/** A deck's games, wins and win rate from its all-time totals. */
export function adminDeckFigures(totals: { games: number; wins: number } | null | undefined): DeckFigures {
  const played = totals?.games ?? 0;
  const wins = totals?.wins ?? 0;
  return { games: played, wins, winRate: played > 0 ? `${Math.round((wins / played) * 100)}%` : '–' };
}

// Players

export interface AdminPlayerRow<P> {
  player: P;
  decks: number;
  games: number;
  /** "6 decks · 41 games" */
  sub: string;
}

/** Players, the most games first, with their deck and game counts. */
export function adminPlayerRows<P extends { id?: string | null; name: string }>(
  players: readonly P[],
  decks: readonly AdminDeck[],
  /** All-time games of each player, by id */
  gameCounts: Readonly<Record<string, number>>,
  query: string,
): AdminPlayerRow<P>[] {
  const deckCount = new Map<string, number>();
  for (const deck of decks) deckCount.set(deck.player_id, (deckCount.get(deck.player_id) ?? 0) + 1);
  return players
    .filter((player) => matches(query, player.name))
    .map((player) => {
      const d = deckCount.get(player.id ?? '') ?? 0;
      const g = gameCounts[player.id ?? ''] ?? 0;
      return { player, decks: d, games: g, sub: `${countLabel(d, 'deck')} · ${countLabel(g, 'game')}` };
    })
    .sort((a, b) => b.games - a.games || a.player.name.localeCompare(b.player.name));
}

// Pods

export function filterAdminPods<P extends { name: string }>(pods: readonly P[], query: string): P[] {
  return pods.filter((pod) => matches(query, pod.name));
}
