/**
 * A game night once it is over: its story. The winners' strip, the figures, the night on the clock,
 * the awards, each player's night, the decks, the games and the turnout; and the night's card in Events.
 * Web and native draw these as they come.
 *
 * Pure, and reads the API's shapes structurally (web's hand types and the generated client's both fit).
 * Games recorded before the tracker kept times, knockouts or who went first are left out of what
 * needs them, never counted as zero.
 */
import { parseDecklistDate } from '../decklist/dates';
import { initial } from '../utils/initial';
import { tableTimeLabel, type NightStatus } from './nights';

// ─── The API's shapes ────────────────────────────────────────────

export interface StoryNightSeat {
  player_id: string;
  player_name: string;
  deck_id: string;
  deck_name: string;
  is_winner?: boolean;
  elimination_type?: string | null;
  eliminated_by_player_id?: string | null;
  commander_image_url?: string | null;
}

export interface StoryNightGame {
  /** Always there from the API; the web's game type leaves it optional. */
  id?: string;
  players: StoryNightSeat[];
  winner_player_id: string;
  duration_seconds?: number | null;
  first_player_position?: number | null;
  started_at?: string | null;
  created_at?: string | null;
}

export interface StoryNightWinner {
  match_id: string;
  player_id: string;
  player_name: string;
  deck_name: string;
  commander_image_url?: string | null;
}

export interface StoryNightPlayer {
  player_id: string;
  player_name: string;
  avatar?: string | null;
  games: number;
  wins: number;
  knockouts: number;
  elo_change?: number | null;
}

export interface StoryNightDeck {
  deck_id: string;
  deck_name: string;
  player_id: string;
  player_name: string;
  colors: string[];
  games: number;
  wins: number;
  commander?: string | null;
  commander_image_url?: string | null;
}

export interface StoryNightWrapup {
  table_seconds: number;
  players: StoryNightPlayer[];
  decks: StoryNightDeck[];
  turnout: { going: number; played: number; no_shows: string[]; walk_ins: string[] };
}

export interface StoryNight {
  title: string;
  starts_at: string;
  location?: string | null;
  status: NightStatus;
  game_count: number;
  winners: StoryNightWinner[];
  mvp?: { player_id: string; player_name: string } | null;
}

export interface StoryNightDetail extends StoryNight {
  games: StoryNightGame[];
  wrapup?: StoryNightWrapup | null;
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;
const HOUR_MS = 60 * 60 * 1000;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** "Owen", "Owen and Jess", "Owen, Jess and Priya" */
export function namesLabel(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

// ─── Which page, and its head ────────────────────────────────────

/** Once a night is over and has games, its page tells its story. */
export function showsStory(night: Pick<StoryNight, 'status' | 'game_count'>): boolean {
  return (night.status === 'over' || night.status === 'wrapped') && night.game_count > 0;
}

/** The latest night that is over with games, through the day after it: Home keeps its card until then. */
export function finishedForHome<N extends Pick<StoryNight, 'status' | 'game_count' | 'starts_at'>>(
  nights: readonly N[],
  now: Date = new Date(),
): N | null {
  const recent = nights.filter(night => {
    const start = new Date(night.starts_at);
    return showsStory(night) && now < new Date(start.getFullYear(), start.getMonth(), start.getDate() + 2);
  });
  return recent.sort((a, b) => Date.parse(b.starts_at) - Date.parse(a.starts_at))[0] ?? null;
}

/** Each game's winner's commander art, in the order the games were played: the night's strip. */
export function nightStrip(night: Pick<StoryNight, 'winners'>): (string | null)[] {
  return night.winners.map(w => w.commander_image_url ?? null);
}

/** "Thursday, Dec 4 · Jess's place" (with the year when it isn't this year). */
export function nightKicker(night: Pick<StoryNight, 'starts_at' | 'location'>, now: Date = new Date()): string {
  const start = new Date(night.starts_at);
  let day = `${WEEKDAYS[start.getDay()]}, ${MONTHS[start.getMonth()]} ${start.getDate()}`;
  if (start.getFullYear() !== now.getFullYear()) day += `, ${start.getFullYear()}`;
  return night.location ? `${day} · ${night.location}` : day;
}

export interface NightFigure {
  key: string;
  value: string;
  label: string;
}

/** Games, time at the table (once any game was timed) and players. */
export function nightFigures(night: StoryNightDetail): NightFigure[] {
  const out: NightFigure[] = [{ key: 'games', value: String(night.game_count), label: 'Games' }];
  const seconds = night.wrapup?.table_seconds ?? 0;
  if (seconds > 0) out.push({ key: 'table', value: tableTimeLabel(seconds), label: 'At the table' });
  out.push({ key: 'players', value: String(night.wrapup?.players.length ?? 0), label: 'Players' });
  return out;
}

/** The night's card in Events: its winner and how many games. */
export function nightCardLine(night: Pick<StoryNight, 'mvp' | 'game_count'>): { winner: string | null; line: string } {
  const games = plural(night.game_count, 'game');
  return night.mvp ? { winner: night.mvp.player_name, line: `${night.mvp.player_name} · ${games}` } : { winner: null, line: games };
}

// ─── The games, in the order they were played ───────────────────

export interface PlayedGame {
  id: string;
  /** When it started; null when the game carries no time at all. */
  start: Date | null;
  /** How long it ran; null for a game saved without its length. */
  seconds: number | null;
  winnerId: string;
  winner: string;
  deck: string;
  art: string | null;
  wentFirstWon: boolean | null;
}

/**
 * The games in the order they started (the API lists them latest first). A game saved without its
 * start started its length before it was saved.
 */
export function playedGames(games: readonly StoryNightGame[]): PlayedGame[] {
  const out = games.map((game, index) => {
    const seconds = game.duration_seconds && game.duration_seconds > 0 ? game.duration_seconds : null;
    const saved = parseDecklistDate(game.created_at);
    const start = parseDecklistDate(game.started_at) ?? (saved ? new Date(saved.getTime() - (seconds ?? 0) * 1000) : null);
    const seat = game.players.find(p => p.player_id === game.winner_player_id);
    const first = game.first_player_position;
    const firstSeat = first != null && first >= 0 ? game.players[first] : undefined;
    return {
      index,
      game: {
        id: game.id ?? `game-${index}`,
        start,
        seconds,
        winnerId: game.winner_player_id,
        winner: seat?.player_name ?? '',
        deck: seat?.deck_name ?? '',
        art: seat?.commander_image_url ?? null,
        wentFirstWon: firstSeat ? firstSeat.player_id === game.winner_player_id : null,
      },
    };
  });
  // Untimed games keep the API's order among themselves, after the timed ones; the API's latest-first becomes first-first
  out.sort((a, b) => {
    const at = a.game.start?.getTime();
    const bt = b.game.start?.getTime();
    if (at != null && bt != null) return at - bt || b.index - a.index;
    if (at != null) return -1;
    if (bt != null) return 1;
    return b.index - a.index;
  });
  return out.map(o => o.game);
}

/** "7:05" (the clock without AM or PM: the night says when it was). */
export function gameClock(date: Date): string {
  return `${date.getHours() % 12 || 12}:${String(date.getMinutes()).padStart(2, '0')}`;
}

export interface GameLine {
  id: string;
  art: string | null;
  winner: string;
  deck: string;
  time: string | null;
  length: string | null;
}

/** The Games list: each game's winner and deck, when it started and how long it ran. */
export function nightGameLines(games: readonly StoryNightGame[]): GameLine[] {
  return playedGames(games).map(g => ({
    id: g.id,
    art: g.art,
    winner: g.winner,
    deck: g.deck,
    time: g.start ? gameClock(g.start) : null,
    length: g.seconds ? tableTimeLabel(g.seconds) : null,
  }));
}

// ─── The night on the clock ─────────────────────────────────────

export interface ClockTick {
  /** 0 to 1 along the axis. */
  at: number;
  label: string;
}

export interface ClockBlock {
  id: string;
  /** 0 to 1 along the axis, where the game started. */
  left: number;
  /** 0 to 1 of the axis, as long as it ran; 0 for a game saved without its length (draw it at the smallest size). */
  width: number;
  /** Which row it sits in: games played side by side at two tables take two rows. */
  lane: number;
  longest: boolean;
  winner: string;
  art: string | null;
}

export interface NightClock {
  ticks: ClockTick[];
  blocks: ClockBlock[];
  lanes: number;
}

/** An untimed game takes this much of the axis when rows are shared out, so its block has room. */
const UNTIMED_SHARE = 0.05;

function hourLabel(date: Date, suffix: boolean): string {
  const hours = date.getHours();
  const label = String(hours % 12 || 12);
  return suffix ? `${label}${hours < 12 ? 'am' : 'pm'}` : label;
}

/**
 * The night on the clock: an axis of whole hours from the first game's start to the last one's end,
 * each game as a block as long as it ran, the longest picked out. Games that overlap go in rows of
 * their own. Null when no game carries a time.
 */
export function nightClock(games: readonly StoryNightGame[]): NightClock | null {
  const played = playedGames(games).filter((g): g is PlayedGame & { start: Date } => g.start != null);
  if (played.length === 0) return null;

  const first = Math.min(...played.map(g => g.start.getTime()));
  const last = Math.max(...played.map(g => g.start.getTime() + (g.seconds ?? 0) * 1000));
  const from = new Date(first);
  from.setMinutes(0, 0, 0);
  const to = new Date(last);
  if (to.getMinutes() || to.getSeconds() || to.getMilliseconds()) to.setHours(to.getHours() + 1, 0, 0, 0);
  const hours = Math.max(1, Math.round((to.getTime() - from.getTime()) / HOUR_MS));
  const span = hours * HOUR_MS;

  // An hour apart, or two once the night runs past six hours, so the labels keep apart on a small phone
  const step = hours > 6 ? 2 : 1;
  const ticks: ClockTick[] = [];
  for (let h = 0; h <= hours; h += step) {
    ticks.push({ at: h / hours, label: hourLabel(new Date(from.getTime() + h * HOUR_MS), h === 0) });
  }

  const timed = played.filter(g => g.seconds != null);
  const longest = timed.length > 1 ? timed.reduce((a, b) => ((b.seconds ?? 0) > (a.seconds ?? 0) ? b : a)) : null;

  const laneEnds: number[] = [];
  const blocks = played.map(g => {
    const left = (g.start.getTime() - from.getTime()) / span;
    const width = g.seconds ? (g.seconds * 1000) / span : 0;
    const end = left + Math.max(width, UNTIMED_SHARE);
    let lane = laneEnds.findIndex(e => e <= left + 1e-6);
    if (lane === -1) lane = laneEnds.push(end) - 1;
    else laneEnds[lane] = end;
    return { id: g.id, left, width, lane, longest: g === longest, winner: g.winner, art: g.art };
  });
  return { ticks, blocks, lanes: laneEnds.length };
}

/**
 * The words on a block of the given width in px: the winner's name where it fits, else their initial,
 * else nothing. Measured for the 12px bold the block is labelled in.
 */
export function clockBlockLabel(name: string, widthPx: number): string {
  const room = widthPx - 12;
  if (name.length * 7.2 <= room) return name;
  return room >= 9 ? initial(name) : '';
}

// ─── Awards ──────────────────────────────────────────────────────

export interface MvpAward {
  playerId: string;
  name: string;
  avatar: string | null;
  detail: string;
}

export interface NightAward {
  key: 'knockouts' | 'fastest' | 'longest' | 'first';
  label: string;
  value: string;
  detail: string;
}

/** Whether any of the night's games recorded who knocked out whom. */
export function hasKnockouts(games: readonly StoryNightGame[]): boolean {
  return games.some(g => g.players.some(p => p.elimination_type != null || p.eliminated_by_player_id != null));
}

/** "2 of 5 won · 4 knockouts" (the knockouts once the night recorded any). */
export function playerNightLine(player: Pick<StoryNightPlayer, 'wins' | 'games' | 'knockouts'>, knockouts: boolean): string {
  const won = `${player.wins} of ${player.games} won`;
  return knockouts ? `${won} · ${plural(player.knockouts, 'knockout')}` : won;
}

/** The night's MVP: the player the wrap-up ranks first, once they have won a game. */
export function nightMvp(night: StoryNightDetail): MvpAward | null {
  const top = night.wrapup?.players[0];
  if (!top || top.wins === 0) return null;
  return { playerId: top.player_id, name: top.player_name, avatar: top.avatar ?? null, detail: playerNightLine(top, hasKnockouts(night.games)) };
}

/**
 * Most knockouts (everyone tied for it), the fastest win, the longest game and wins going first.
 * Each only when the night's games recorded what it needs; the longest game once two were timed
 * (one game is the fastest and the longest at once). Ties for time go to the earlier game.
 */
export function nightAwards(night: StoryNightDetail): NightAward[] {
  const out: NightAward[] = [];
  const players = night.wrapup?.players ?? [];
  const most = Math.max(0, ...players.map(p => p.knockouts));
  if (hasKnockouts(night.games) && most > 0) {
    const names = players.filter(p => p.knockouts === most).map(p => p.player_name);
    out.push({ key: 'knockouts', label: 'Most knockouts', value: String(most), detail: namesLabel(names) });
  }

  const timed = playedGames(night.games).filter(g => g.seconds != null);
  if (timed.length > 0) {
    const fastest = timed.reduce((a, b) => ((b.seconds ?? 0) < (a.seconds ?? 0) ? b : a));
    out.push({ key: 'fastest', label: 'Fastest win', value: tableTimeLabel(fastest.seconds ?? 0), detail: `${fastest.winner} · ${fastest.deck}` });
  }
  if (timed.length > 1) {
    const longest = timed.reduce((a, b) => ((b.seconds ?? 0) > (a.seconds ?? 0) ? b : a));
    out.push({ key: 'longest', label: 'Longest game', value: tableTimeLabel(longest.seconds ?? 0), detail: `${longest.winner} won it` });
  }

  const first = playedGames(night.games).filter(g => g.wentFirstWon != null);
  if (first.length > 0) {
    const won = first.filter(g => g.wentFirstWon).length;
    out.push({ key: 'first', label: 'Went first', value: `${won} of ${first.length}`, detail: 'won going first' });
  }
  return out;
}

// ─── Players, decks, turnout ─────────────────────────────────────

export interface PlayerNight {
  playerId: string;
  rank: number;
  name: string;
  avatar: string | null;
  line: string;
  elo: number | null;
}

/** Each player's night, in the wrap-up's order: games won, knockouts and their Elo change. */
export function nightPlayers(night: StoryNightDetail): PlayerNight[] {
  const knockouts = hasKnockouts(night.games);
  return (night.wrapup?.players ?? []).map((p, i) => ({
    playerId: p.player_id,
    rank: i + 1,
    name: p.player_name,
    avatar: p.avatar ?? null,
    line: playerNightLine(p, knockouts),
    elo: p.elo_change ?? null,
  }));
}

export interface DeckNight {
  deckId: string;
  name: string;
  commander: string | null;
  art: string | null;
  colors: string[];
  wins: number;
  losses: number;
}

/** The decks that came out, most wins first, each with its record on the night. */
export function nightDecks(night: StoryNightDetail): DeckNight[] {
  return (night.wrapup?.decks ?? []).map(d => ({
    deckId: d.deck_id,
    name: d.deck_name,
    commander: d.commander ?? null,
    art: d.commander_image_url ?? null,
    colors: d.colors,
    wins: d.wins,
    losses: d.games - d.wins,
  }));
}

export interface NightTurnout {
  figures: NightFigure[];
  /** No-shows and walk-ins, each only when there is someone in it. */
  rows: { key: 'no-shows' | 'walk-ins'; title: string; names: string }[];
}

/**
 * Who said they'd come against who did. A walk-in played without saying they were going (a maybe,
 * a no, or no answer at all); a no-show said going and played no game.
 */
export function nightTurnout(night: StoryNightDetail): NightTurnout | null {
  const t = night.wrapup?.turnout;
  if (!t) return null;
  const rows: NightTurnout['rows'] = [];
  if (t.no_shows.length) rows.push({ key: 'no-shows', title: 'No-shows', names: t.no_shows.join(', ') });
  if (t.walk_ins.length) rows.push({ key: 'walk-ins', title: 'Walk-ins', names: t.walk_ins.join(', ') });
  return {
    figures: [
      { key: 'going', value: String(t.going), label: 'Said going' },
      { key: 'played', value: String(t.played), label: 'Played' },
    ],
    rows,
  };
}
