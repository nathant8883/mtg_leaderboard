/**
 * Shared logic for the me screens, used by both the web and the native app:
 * profile, badges, decks, a player's page, leaderboard, seasons and the recap.
 * Everything here is pure; the apps fetch and draw.
 */
import type { ProfileBadge, ProfileBadgeFigure } from '../profile/badges';
import { ordinal } from '../utils/rarity';
import { getColorIdentityName, MANA_COLORS, sortManaColors } from '../utils/manaColors';
import { seasonName } from '../utils/seasonBadges';

/** Games a player or a deck needs in a season before it is ranked (backend: season_stats.py) */
export const MIN_GAMES_TO_RANK = 4;

function isNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

// ---------------------------------------------------------------------------
// Profile figures
// ---------------------------------------------------------------------------

export interface ProfileFigure {
  key: 'elo' | 'wins' | 'games' | 'winRate';
  /** "Elo", "Wins", "Games", "Win rate" */
  label: string;
  /** "998", "9", "34", "26%"; a dash when there is nothing to show */
  value: string;
}

export interface ProfileFigureInput {
  elo?: number | null;
  wins?: number | null;
  games?: number | null;
  /** Percent, 0-100 */
  winRate?: number | null;
}

const DASH = '—';

/**
 * Wins as a share of games, 0-100 and unrounded; null with no games. The API's rates are
 * already rounded to a decimal, and rounding one again can land a point off (9 of 34 is
 * 26.47, sent as 26.5, which would show as 27%).
 */
export function winRateOf(wins: number | null | undefined, games: number | null | undefined): number | null {
  if (!isNumber(wins) || !isNumber(games) || games <= 0) return null;
  return (wins / games) * 100;
}

/** The four figures under a profile's name: Elo, Wins, Games, Win rate */
export function profileFigures({ elo, wins, games, winRate }: ProfileFigureInput): ProfileFigure[] {
  const count = (value: number | null | undefined) => (isNumber(value) ? String(Math.round(value)) : DASH);
  // From the record itself when there is one; the given rate otherwise
  const rate = winRateOf(wins, games) ?? (isNumber(winRate) ? winRate : null);
  return [
    { key: 'elo', label: 'Elo', value: count(elo) },
    { key: 'wins', label: 'Wins', value: count(wins) },
    { key: 'games', label: 'Games', value: count(games) },
    { key: 'winRate', label: 'Win rate', value: rate != null ? `${Math.round(rate)}%` : DASH },
  ];
}

export interface ProfileFavorite {
  key: 'color' | 'identity';
  label: string;
  /** W U B R G letters, in that order */
  colors: string[];
  /** Red, Izzet, Mono-Green */
  name: string;
}

/** A player's favourite colour and colour identity across their decks, as the profile shows them; either is left out when they have none */
export function profileFavorites({ color, identity }: { color?: string | null; identity?: readonly string[] | null }): ProfileFavorite[] {
  const out: ProfileFavorite[] = [];
  const single = color ? sortManaColors([color]) : [];
  if (single.length) out.push({ key: 'color', label: 'Favorite color', colors: single, name: MANA_COLORS[single[0]].name });
  const combo = identity ? sortManaColors([...identity]) : [];
  if (combo.length) out.push({ key: 'identity', label: 'Favorite identity', colors: combo, name: getColorIdentityName(combo.join('')) });
  return out;
}

// ---------------------------------------------------------------------------
// Head to head (the matchups data Pod Dynamics uses)
// ---------------------------------------------------------------------------

export interface MatchupRecord {
  /** Games the row's player won with the column's player at the table */
  wins: number;
  /** Games the column's player won with the row's player at the table */
  losses: number;
  /** Games they both played */
  games: number;
}

/** `matchups[a][b]` is a's record against b */
export type MatchupTable = Record<string, Record<string, MatchupRecord | undefined> | undefined>;

export interface MatchupsInput {
  players?: readonly { id: string; name: string }[] | null;
  matchups?: MatchupTable | null;
}

export interface HeadToHeadRecord {
  mine: number;
  theirs: number;
  games: number;
}

/** One player's record against another, or null when the data has no line for the pair */
export function headToHead(
  matchups: MatchupTable | null | undefined,
  meId: string | null | undefined,
  themId: string | null | undefined,
): HeadToHeadRecord | null {
  if (!matchups || !meId || !themId || meId === themId) return null;
  const record = matchups[meId]?.[themId];
  if (!record) return null;
  return { mine: record.wins ?? 0, theirs: record.losses ?? 0, games: record.games ?? 0 };
}

export interface Rival extends HeadToHeadRecord {
  id: string;
  name: string;
}

/** Everyone a player has shared a table with, most games together first */
export function rivals(data: MatchupsInput | null | undefined, meId: string | null | undefined): Rival[] {
  if (!data || !meId) return [];
  const list: Rival[] = [];
  for (const player of data.players ?? []) {
    const record = headToHead(data.matchups, meId, player.id);
    if (record && record.games > 0) list.push({ id: player.id, name: player.name, ...record });
  }
  return list.sort((a, b) => b.games - a.games || a.name.localeCompare(b.name));
}

// ---------------------------------------------------------------------------
// Leaderboard
// ---------------------------------------------------------------------------

export interface RankedRow<T> {
  /** 1 is first */
  rank: number;
  entry: T;
}

/** Players who have not played enough to rank, grouped by how far along they are */
export interface ProvisionalGroup<T> {
  /** Games played so far */
  played: number;
  /** Games it takes to be ranked */
  needed: number;
  entries: T[];
}

export interface PlayerStandings<T> {
  ranked: RankedRow<T>[];
  provisional: ProvisionalGroup<T>[];
}

/**
 * The leaderboard's player list: the ranked in the order the API gives them, and the rest as
 * groups for the strip of faces under the list, the closest to ranking first.
 */
export function playerStandings<T extends { ranked: boolean; games_played: number }>(
  players: readonly T[] | null | undefined,
  needed: number = MIN_GAMES_TO_RANK,
): PlayerStandings<T> {
  const ranked: RankedRow<T>[] = [];
  const groups = new Map<number, T[]>();
  for (const entry of players ?? []) {
    if (entry.ranked) {
      ranked.push({ rank: ranked.length + 1, entry });
    } else {
      const played = Math.max(0, Math.min(needed, Math.floor(entry.games_played || 0)));
      groups.set(played, [...(groups.get(played) ?? []), entry]);
    }
  }
  const provisional = [...groups.entries()]
    .sort(([a], [b]) => b - a)
    .map(([played, entries]) => ({ played, needed, entries }));
  return { ranked, provisional };
}

export interface PlacedDeck<T> {
  /** 1 is first; null for a deck that has not played enough to rank */
  place: number | null;
  entry: T;
}

/** The leaderboard's decks: ranked decks with their place, then the unranked ones */
export function deckStandings<T extends { ranked: boolean }>(decks: readonly T[] | null | undefined): PlacedDeck<T>[] {
  const ranked: PlacedDeck<T>[] = [];
  const rest: PlacedDeck<T>[] = [];
  for (const entry of decks ?? []) {
    if (entry.ranked) ranked.push({ place: ranked.length + 1, entry });
    else rest.push({ place: null, entry });
  }
  return [...ranked, ...rest];
}

/** A player's Elo after each game, oldest first: the series a leaderboard sparkline draws */
export function eloSeries(history: readonly { elo: number }[] | null | undefined): number[] {
  return (history ?? []).map((point) => point.elo).filter(isNumber);
}

// ---------------------------------------------------------------------------
// Decks
// ---------------------------------------------------------------------------

export interface DeckRecord {
  games_played: number;
  wins: number;
  /** Percent, 0-100 */
  win_rate: number;
  disabled?: boolean | null;
  commander_image_url?: string | null;
}

/**
 * The deck whose art heads a player's page: the best win rate among decks that have played
 * enough to rank, otherwise the most played. Disabled decks and decks without art come last.
 */
export function bestDeck<T extends DeckRecord>(decks: readonly T[] | null | undefined, needed: number = MIN_GAMES_TO_RANK): T | null {
  const list = [...(decks ?? [])];
  if (list.length === 0) return null;
  const score = (deck: T) => [
    deck.commander_image_url ? 1 : 0,
    deck.disabled ? 0 : 1,
    deck.games_played >= needed ? 1 : 0,
    deck.games_played >= needed ? deck.win_rate : 0,
    deck.wins,
    deck.games_played,
  ];
  return list.reduce((best, deck) => {
    const [a, b] = [score(deck), score(best)];
    for (let i = 0; i < a.length; i += 1) {
      if (a[i] !== b[i]) return a[i] > b[i] ? deck : best;
    }
    return best;
  });
}

/** What a new deck is called until its owner names it: its commander (the front face of a two-faced card) */
export function suggestDeckName(commander: string | null | undefined): string {
  return (commander ?? '').split('//')[0].trim();
}

// ---------------------------------------------------------------------------
// A player's games
// ---------------------------------------------------------------------------

export interface ProfileGameSeat {
  player_id: string;
  player_name: string;
  deck_name?: string | null;
  deck_colors?: readonly string[] | null;
  commander_image_url?: string | null;
  elimination_order?: number | null;
  is_winner?: boolean | null;
  elo_change?: number | null;
}

export interface ProfileGameMatch {
  id?: string | null;
  match_date: string;
  winner_player_id?: string | null;
  players: readonly ProfileGameSeat[];
}

export interface ProfileGame {
  id: string | null;
  /** YYYY-MM-DD */
  date: string;
  deckName: string;
  art: string | null;
  colors: string[];
  won: boolean;
  /** Finishing place, 1 is the winner. Null when the game only recorded who won. */
  place: number | null;
  /** How many sat down */
  players: number;
  winnerName: string | null;
  /** "Won", or "Jess won" */
  result: string;
  eloChange: number | null;
}

/** The games a player sat in, in the order given (the API sends newest first), as rows for their profile */
export function playerGames(matches: readonly ProfileGameMatch[] | null | undefined, playerId: string | null | undefined): ProfileGame[] {
  if (!playerId) return [];
  const games: ProfileGame[] = [];
  for (const match of matches ?? []) {
    const seat = match.players.find((player) => player.player_id === playerId);
    if (!seat) continue;
    const winner = match.players.find((player) => player.is_winner || player.player_id === match.winner_player_id) ?? null;
    const won = winner?.player_id === playerId;
    games.push({
      id: match.id ?? null,
      date: match.match_date.slice(0, 10),
      deckName: seat.deck_name ?? '',
      art: seat.commander_image_url || null,
      colors: [...(seat.deck_colors ?? [])],
      won,
      place: won ? 1 : isNumber(seat.elimination_order) ? seat.elimination_order : null,
      players: match.players.length,
      winnerName: winner?.player_name ?? null,
      result: won ? 'Won' : winner ? `${winner.player_name} won` : '',
      eloChange: isNumber(seat.elo_change) ? seat.elo_change : null,
    });
  }
  return games;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Dec 3" for a YYYY-MM-DD date, with the year when it is not `today`'s: "Dec 3, 2025" */
export function shortDate(date: string | null | undefined, today?: string | null): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(date ?? '');
  if (!match) return '';
  const [, year, month, day] = match;
  const name = MONTHS[Number(month) - 1];
  if (!name) return '';
  const sameYear = !today || today.slice(0, 4) === year;
  return sameYear ? `${name} ${Number(day)}` : `${name} ${Number(day)}, ${year}`;
}

// ---------------------------------------------------------------------------
// Seasons
// ---------------------------------------------------------------------------

function dayNumber(date: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(date);
  if (!match) return null;
  return Math.floor(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) / 86_400_000);
}

export interface SeasonSpan {
  /** YYYY-MM-DD */
  start: string;
  /** YYYY-MM-DD, inclusive */
  end: string;
  days_remaining: number;
}

/** How far through a season today is, 0 to 1, from its dates and the days it has left */
export function seasonProgress(season: SeasonSpan | null | undefined): number {
  if (!season) return 0;
  const [start, end] = [dayNumber(season.start), dayNumber(season.end)];
  if (start == null || end == null) return 0;
  const length = end - start + 1;
  if (length <= 0) return 1;
  const left = Math.max(0, isNumber(season.days_remaining) ? season.days_remaining : 0);
  return Math.min(1, Math.max(0, (length - left) / length));
}

/** "Sep 2026" for a YYYY-MM-DD date: when a finished season ended */
export function monthLabel(date: string | null | undefined): string {
  const match = /^(\d{4})-(\d{2})/.exec(date ?? '');
  if (!match) return '';
  const name = MONTHS[Number(match[2]) - 1];
  return name ? `${name} ${match[1]}` : '';
}

/** The parts of a season award a finished season's card reads */
export interface ChampionAward {
  award_type: 'player_placement' | 'deck_placement' | 'peak_elo';
  placement: number;
  player_id: string;
  player_name: string;
  player_picture?: string | null;
  player_custom_avatar?: string | null;
  deck_name?: string | null;
  commander_image_url?: string | null;
  colors?: readonly string[] | null;
  stats?: { wins?: number | null; losses?: number | null; games_played?: number | null } | null;
}

export interface SeasonChampion {
  playerId: string;
  name: string;
  picture: string | null;
  customAvatar: string | null;
  wins: number | null;
  losses: number | null;
  /** The art on the card: the champion's own placed deck, otherwise the season's top deck */
  art: string | null;
  /** That deck's colours */
  colors: string[];
  deckName: string | null;
}

/** Who won a finished season, with the deck whose art heads their card. Null when nobody ranked. */
export function seasonChampion(awards: readonly ChampionAward[] | null | undefined): SeasonChampion | null {
  const list = awards ?? [];
  const champion = list.find((award) => award.award_type === 'player_placement' && award.placement === 1);
  if (!champion) return null;
  const decks = list.filter((award) => award.award_type === 'deck_placement').sort((a, b) => a.placement - b.placement);
  const deck = decks.find((award) => award.player_id === champion.player_id) ?? decks[0] ?? null;
  const stats = champion.stats ?? {};
  const wins = isNumber(stats.wins) ? stats.wins : null;
  const losses = isNumber(stats.losses) ? stats.losses : wins != null && isNumber(stats.games_played) ? stats.games_played - wins : null;
  return {
    playerId: champion.player_id,
    name: champion.player_name,
    picture: champion.player_picture ?? null,
    customAvatar: champion.player_custom_avatar ?? null,
    wins,
    losses,
    art: deck?.commander_image_url || null,
    colors: [...(deck?.colors ?? [])],
    deckName: deck?.deck_name ?? null,
  };
}

export interface RecapSummary {
  season: { label: string };
  pod_name?: string | null;
  rank?: number | null;
  games_played: number;
  wins: number;
  losses: number;
  elo?: number | null;
}

/** A season recap in one line, for the share sheet: "1st in Season 1 · Thursday Night Magic · 14–9 · 1021 Elo" */
export function recapShareText(recap: RecapSummary): string {
  const parts = [isNumber(recap.rank) ? `${ordinal(recap.rank)} in ${recap.season.label}` : recap.season.label];
  if (recap.pod_name) parts.push(recap.pod_name);
  if (recap.games_played > 0) parts.push(`${recap.wins}–${recap.losses}`);
  if (isNumber(recap.elo)) parts.push(`${Math.round(recap.elo)} Elo`);
  return parts.join(' · ');
}

// ---------------------------------------------------------------------------
// Badge sheet
// ---------------------------------------------------------------------------

/** A player's line in an event's standings */
export interface EventStandingLine {
  player_id: string;
  wins: number;
  round_points?: readonly number[] | null;
}

/**
 * What a badge's sheet shows under the coin. Season and deck badges carry their own figures;
 * an event badge gets its record from that event's standings (a win is a round won), ahead of
 * its points.
 */
export function badgeSheetFigures(
  badge: ProfileBadge,
  standings?: readonly EventStandingLine[] | null,
  playerId?: string | null,
): ProfileBadgeFigure[] {
  if (badge.kind !== 'event') return badge.figures;
  const line = playerId ? (standings ?? []).find((entry) => entry.player_id === playerId) : undefined;
  const rounds = line?.round_points?.length ?? 0;
  if (!line || rounds === 0) return badge.figures;
  const wins = Math.max(0, Math.min(rounds, line.wins || 0));
  return [
    { key: 'record', label: 'Record', value: `${wins}–${rounds - wins}` },
    { key: 'winRate', label: 'Win rate', value: `${Math.round((wins / rounds) * 100)}%` },
    ...badge.figures,
  ];
}

export type BadgeDestination =
  | { kind: 'season'; season: number; podId: string | null; decks: boolean; label: string }
  | { kind: 'event'; eventId: string; label: string };

/** Where a badge's sheet leads: that season's standings (its decks for a deck badge), or that event */
export function badgeDestination(badge: ProfileBadge): BadgeDestination | null {
  if (badge.kind === 'event') {
    return badge.eventId ? { kind: 'event', eventId: badge.eventId, label: badge.subtitle } : null;
  }
  if (badge.season == null) return null;
  return {
    kind: 'season',
    season: badge.season,
    podId: badge.podId,
    decks: badge.kind === 'deck',
    label: `${seasonName(badge.season)} standings`,
  };
}

// ---------------------------------------------------------------------------
// One request per key (a deck's bracket, a player's Elo history)
// ---------------------------------------------------------------------------

export interface RequestCache<V> {
  /** The value for a key: asked for once, then shared by everyone who asks */
  get(key: string): Promise<V>;
  /** The value if it has already arrived */
  peek(key: string): V | undefined;
  /** Forget a key, so the next ask loads it again */
  delete(key: string): void;
  clear(): void;
}

/**
 * Remembers what `load` returned for each key. A load that fails is forgotten, so the next
 * ask tries again.
 */
export function createRequestCache<V>(load: (key: string) => Promise<V>): RequestCache<V> {
  const pending = new Map<string, Promise<V>>();
  const settled = new Map<string, V>();
  return {
    get(key) {
      const known = pending.get(key);
      if (known) return known;
      const request: Promise<V> = load(key).then(
        (value) => {
          if (pending.get(key) === request) settled.set(key, value);
          return value;
        },
        (error: unknown) => {
          if (pending.get(key) === request) pending.delete(key);
          throw error;
        },
      );
      pending.set(key, request);
      return request;
    },
    peek(key) {
      return settled.get(key);
    },
    delete(key) {
      pending.delete(key);
      settled.delete(key);
    },
    clear() {
      pending.clear();
      settled.clear();
    },
  };
}
