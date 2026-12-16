/**
 * Shared logic for the stats screens (Trends, Decks, Combat, Rivals, Insights) and the deck
 * page (List, Stats, Bracket, History), used by both the web and the native app.
 *
 * Everything here turns an API answer into what a screen draws. Nothing fetches, and nothing
 * names a colour: series are keyed by mana letter, rarity or a 0 to 1 strength, and each
 * platform reads its tokens from those.
 */
import { isPlayedBoard } from '../decklist/playedCards';
import type { BracketCardKey, DeckBracket, DeckStats, DecklistCard, DecklistVersion, ManaKey } from '../types/decklist';
import { identityColors, type IdentityColor } from '../utils/identity';
import { getColorIdentityName as identityName } from '../utils/manaColors';
import { ordinal, rarityForTier, type Rarity } from '../utils/rarity';
import { powerText, rankBracket, rankLean, type RankLean } from './power';
import { getWinRateTier, WIN_RATE_TIER_BANDS, WIN_RATE_TIER_MIN_GAMES, type TierLetter } from '../utils/tiers';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function whole(value: number | null | undefined): number {
  return value != null && Number.isFinite(value) && value > 0 ? Math.trunc(value) : 0;
}

function percentOf(part: number, total: number): number {
  return total > 0 ? Math.round((part / total) * 100) : 0;
}

/** "Dec 4" for a `YYYY-MM-DD` day (or a longer ISO date); empty when it can't be read. */
export function statsDay(date: string | null | undefined): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(date ?? '');
  if (!match) return '';
  const month = MONTHS[Number(match[2]) - 1];
  return month ? `${month} ${Number(match[3])}` : '';
}

/** "Nov 2026" for a `YYYY-MM` month; empty when it can't be read. */
export function statsMonth(month: string | null | undefined): string {
  const match = /^(\d{4})-(\d{2})/.exec(month ?? '');
  if (!match) return '';
  const name = MONTHS[Number(match[2]) - 1];
  return name ? `${name} ${match[1]}` : '';
}

// ---------------------------------------------------------------------------------------------
// Bracket
// ---------------------------------------------------------------------------------------------

/** The Commander brackets, lowest first. */
export const BRACKETS = [1, 2, 3, 4, 5] as const;

export const BRACKET_NAMES: Record<number, string> = {
  1: 'Exhibition',
  2: 'Battlecruiser',
  3: 'Clash',
  4: 'High-Power',
  5: 'Unlimited',
};

function knownBracket(bracket: number | null | undefined): number | null {
  return bracket != null && BRACKET_NAMES[bracket] ? bracket : null;
}

/** "High-Power" for 4; empty for anything that is not a bracket. */
export function bracketName(bracket: number | null | undefined): string {
  const known = knownBracket(bracket);
  return known ? BRACKET_NAMES[known] : '';
}

/** The short tag a deck tile carries: "B3". Empty for anything that is not a bracket. */
export function bracketTag(bracket: number | null | undefined): string {
  const known = knownBracket(bracket);
  return known ? `B${known}` : '';
}

/** "Bracket 4, High-Power": what a screen reader is told where the screen shows the number alone. */
export function bracketLabel(bracket: number | null | undefined): string {
  const known = knownBracket(bracket);
  return known ? `Bracket ${known}, ${BRACKET_NAMES[known]}` : '';
}

/** Where a step of the 1 to 5 scale sits against the deck's bracket. */
export type BracketStep = 'below' | 'on' | 'above';

/** The 1 to 5 scale for a deck: the steps under its bracket, the bracket itself, the steps above. */
export function bracketScale(bracket: number | null | undefined): { bracket: number; step: BracketStep }[] {
  const at = knownBracket(bracket) ?? 0;
  return BRACKETS.map((value) => ({ bracket: value, step: value === at ? 'on' : value < at ? 'below' : 'above' }));
}

/** What a bracket estimate counts, in the order the screens list them. */
export const BRACKET_REASONS: { key: BracketCardKey; title: string }[] = [
  { key: 'game_changers', title: 'Game Changers' },
  { key: 'fast_mana_game_changers', title: 'Fast mana Game Changers' },
  { key: 'combos', title: 'Combos' },
  { key: 'mass_land_denial', title: 'Mass land denial' },
  { key: 'extra_turns', title: 'Extra turns' },
  { key: 'tutors', title: 'Tutors' },
];

export interface BracketReasonRow {
  key: BracketCardKey;
  title: string;
  /** How many the deck has. Known even when the list is hidden. */
  count: number;
  /** Whether this is one of the things the estimate rests on. */
  counted: boolean;
  /** Card names, one group per grid: a single group, or one per combo. Empty when the list is hidden. */
  groups: string[][];
}

/** The reasons a bracket estimate found something for, each with its cards. */
export function bracketReasonRows(bracket: DeckBracket | null | undefined): BracketReasonRow[] {
  if (!bracket) return [];
  const rows: BracketReasonRow[] = [];
  for (const { key, title } of BRACKET_REASONS) {
    let groups: string[][];
    if (key === 'combos') {
      groups = (bracket.combos ?? []).map((combo) => [...combo.cards]).filter((cards) => cards.length > 0);
    } else {
      const names = bracket[key] ?? [];
      groups = names.length > 0 ? [[...names]] : [];
    }
    const listed = key === 'combos' ? groups.length : (groups[0]?.length ?? 0);
    const count = whole(bracket.counts?.[key]) || listed;
    // The estimate names its combo reason after the two-card combos it counts
    const reasons = bracket.reasons ?? [];
    const counted = reasons.includes(key) || (key === 'combos' && reasons.includes('two_card_combos'));
    if (count > 0) rows.push({ key, title, count, counted, groups });
  }
  return rows;
}

export interface BracketSource {
  key: 'set' | 'auto';
  /** "Moxfield", "Moxfield auto" */
  label: string;
  bracket: number;
}

/** The brackets the list's own site gives the deck: the one its owner set, and the site's own when it differs. */
export function bracketSources(bracket: DeckBracket | null | undefined, sourceName: string): BracketSource[] {
  if (!bracket) return [];
  const sources: BracketSource[] = [];
  if (bracket.source_bracket != null) sources.push({ key: 'set', label: sourceName, bracket: bracket.source_bracket });
  if (bracket.source_auto_bracket != null && bracket.source_auto_bracket !== bracket.source_bracket) {
    sources.push({ key: 'auto', label: `${sourceName} auto`, bracket: bracket.source_auto_bracket });
  }
  return sources;
}

// ---------------------------------------------------------------------------------------------
// Cards
// ---------------------------------------------------------------------------------------------

export type CardImageSize = 'small' | 'normal' | 'large';

const SCRYFALL_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** The picture of a card's printing on Scryfall's image host; null when the printing is not known. */
export function cardImageUrl(card: Pick<DecklistCard, 'scryfall_id'> | null | undefined, size: CardImageSize = 'normal'): string | null {
  const id = (card?.scryfall_id ?? '').trim().toLowerCase();
  if (!SCRYFALL_ID.test(id)) return null;
  return `https://cards.scryfall.io/${size}/front/${id[0]}/${id[1]}/${id}.jpg`;
}

/** The card's page on Scryfall; null when the printing is not known. */
export function cardPageUrl(card: Pick<DecklistCard, 'set_code' | 'collector_number'> | null | undefined): string | null {
  if (!card?.set_code || !card.collector_number) return null;
  return `https://scryfall.com/card/${encodeURIComponent(card.set_code)}/${encodeURIComponent(card.collector_number)}`;
}

const LEFT_OFF_LIST: readonly string[] = ['maybeboard', 'sideboard'];

/**
 * The cards a decklist shows: everything but the maybe board and the side board. Unlike
 * playedCards() this keeps companions, signature spells and the like, which the list has
 * always shown under their own headings.
 */
export function listedCards<T extends { board: string }>(cards: readonly T[] | null | undefined): T[] {
  return (cards ?? []).filter((card) => !LEFT_OFF_LIST.includes(card.board));
}

function nameKey(name: string): string {
  return name.trim().toLowerCase();
}

/**
 * Finds a list's card by a name the bracket estimate gives, so its picture can be shown.
 * A played card is preferred over the same name on another board; either face of a
 * two-faced card finds it.
 */
export function cardFinder<T extends Pick<DecklistCard, 'name' | 'board'>>(cards: readonly T[] | null | undefined): (name: string) => T | null {
  const byName = new Map<string, T>();
  const ordered = [...(cards ?? [])].sort((a, b) => Number(isPlayedBoard(b.board)) - Number(isPlayedBoard(a.board)));
  for (const card of ordered) {
    for (const key of [card.name, ...card.name.split(' // ')].map(nameKey)) {
      if (key && !byName.has(key)) byName.set(key, card);
    }
  }
  return (name) => byName.get(nameKey(name)) ?? byName.get(nameKey(name.split(' // ')[0])) ?? null;
}

// ---------------------------------------------------------------------------------------------
// Deck stats
// ---------------------------------------------------------------------------------------------

/** The colours a curve column is stacked from, in legend order. */
export const CURVE_KEYS: readonly ManaKey[] = ['W', 'U', 'B', 'R', 'G', 'M', 'C'];

const CURVE_TOP = 7;

export interface ManaCurveColumn {
  manaValue: number;
  /** "0" to "6", then "7+" */
  label: string;
  total: number;
  /** From the bottom of the stack up. */
  segments: { key: ManaKey; count: number }[];
}

export interface ManaCurve {
  columns: ManaCurveColumn[];
  /** The colours the deck has cards in, in legend order. */
  keys: ManaKey[];
  /** Cards in the tallest column. */
  max: number;
}

/**
 * The mana curve stacked by colour: eight columns, 0 to 7 and up. The colour with the most
 * cards sits at the bottom of every stack, so the biggest series reads along the baseline.
 */
export function manaCurve(stats: Pick<DeckStats, 'curve'> | null | undefined): ManaCurve {
  const rows = stats?.curve ?? [];
  const totals = new Map<ManaKey, number>(CURVE_KEYS.map((key) => [key, 0]));
  for (const row of rows) for (const key of CURVE_KEYS) totals.set(key, (totals.get(key) ?? 0) + whole(row[key]));

  const keys = CURVE_KEYS.filter((key) => (totals.get(key) ?? 0) > 0);
  const stack = [...keys].sort((a, b) => (totals.get(b) ?? 0) - (totals.get(a) ?? 0));

  const columns: ManaCurveColumn[] = [];
  for (let manaValue = 0; manaValue <= CURVE_TOP; manaValue += 1) {
    // Anything past the last column belongs to it
    const inColumn = rows.filter((entry) => Math.min(CURVE_TOP, Math.max(0, Math.trunc(entry.mana_value))) === manaValue);
    const segments = stack
      .map((key) => ({ key, count: inColumn.reduce((sum, row) => sum + whole(row[key]), 0) }))
      .filter((segment) => segment.count > 0);
    columns.push({
      manaValue,
      label: manaValue === CURVE_TOP ? `${CURVE_TOP}+` : String(manaValue),
      total: segments.reduce((sum, segment) => sum + segment.count, 0),
      segments,
    });
  }
  return { columns, keys, max: Math.max(0, ...columns.map((column) => column.total)) };
}

const CARD_TYPES: [string, string][] = [
  ['Creature', 'Creatures'],
  ['Instant', 'Instants'],
  ['Sorcery', 'Sorceries'],
  ['Artifact', 'Artifacts'],
  ['Enchantment', 'Enchantments'],
  ['Planeswalker', 'Planeswalkers'],
  ['Battle', 'Battles'],
  ['Land', 'Lands'],
];

export interface CardTypeCount {
  key: string;
  /** "Instants" */
  title: string;
  count: number;
}

/** How many cards of each type a deck plays; types it has none of are left out. */
export function cardTypeCounts(stats: Pick<DeckStats, 'types'> | null | undefined): CardTypeCount[] {
  const types = stats?.types ?? {};
  return CARD_TYPES.map(([key, title]) => ({ key, title, count: whole(types[key]) })).filter((type) => type.count > 0);
}

export interface VersionSummary {
  /** Cards added, quantities summed. */
  added: number;
  removed: number;
  /** The list as it was first linked: nothing to compare it with. */
  first: boolean;
}

export function versionSummary(version: Pick<DecklistVersion, 'number' | 'added' | 'removed'>): VersionSummary {
  const added = (version.added ?? []).reduce((sum, change) => sum + change.quantity, 0);
  const removed = (version.removed ?? []).reduce((sum, change) => sum + change.quantity, 0);
  return { added, removed, first: version.number === 1 && added === 0 && removed === 0 };
}

// ---------------------------------------------------------------------------------------------
// The deck page's figures and games
// ---------------------------------------------------------------------------------------------

export interface DeckFigureInput {
  games_played?: number | null;
  wins?: number | null;
  losses?: number | null;
}

export interface DeckFigure {
  key: 'games' | 'winRate' | 'record' | 'bracket' | 'power';
  label: string;
  value: string;
  /** Bracket: its power under or over its list's rules bracket */
  lean?: RankLean;
}

/** The bracket a deck is shown in, as Power's rankings group it: its power's band, never below its list's rules
 *  bracket; the rules bracket alone without a power, nothing without a list. */
export function deckBracket(rules: number | null | undefined, power: number | null | undefined): { bracket: number; lean: RankLean } | null {
  const known = knownBracket(rules);
  if (!known) return null;
  if (power == null || !Number.isFinite(power)) return { bracket: known, lean: null };
  return { bracket: rankBracket({ power, bracket: known }), lean: rankLean({ power, bracket: known }) };
}

/** Four figures at most: Win rate, Record, Bracket for a deck with a list (as `deckBracket` gives it) and Power
 *  when it has one, with Games first when either is missing. */
export function deckFigures(record: DeckFigureInput | null | undefined, bracket?: number | null, power?: number | null): DeckFigure[] {
  const games = whole(record?.games_played);
  const wins = whole(record?.wins);
  const losses = record?.losses != null ? whole(record.losses) : Math.max(0, games - wins);
  const figures: DeckFigure[] = [
    { key: 'winRate', label: 'Win rate', value: games > 0 ? `${percentOf(wins, games)}%` : '—' },
    { key: 'record', label: 'Record', value: `${wins}–${losses}` },
  ];
  const shown = deckBracket(bracket, power);
  if (shown) figures.push({ key: 'bracket', label: 'Bracket', value: String(shown.bracket), lean: shown.lean });
  if (power != null && Number.isFinite(power)) figures.push({ key: 'power', label: 'Power', value: powerText(power) });
  if (figures.length < 4) figures.unshift({ key: 'games', label: 'Games', value: String(games) });
  return figures;
}

export interface DeckGameSeat {
  player_id: string;
  player_name?: string | null;
  deck_id?: string | null;
  elimination_order?: number | null;
  is_winner?: boolean | null;
}

export interface DeckGameMatch {
  id?: string | null;
  match_date?: string | null;
  winner_deck_id?: string | null;
  players: readonly DeckGameSeat[];
}

export interface DeckGame {
  id: string | null;
  /** "Dec 3" */
  day: string;
  won: boolean;
  /** Where the deck finished, when the game recorded it. */
  place: number | null;
  /** "Won", "2nd of 4", "Lost" */
  result: string;
  /** Who played it. */
  pilot: string;
  /** Everyone else at the table. */
  others: string[];
}

/** The games a deck was played in, in the order given (the API sends the newest first). */
export function deckGames(matches: readonly DeckGameMatch[] | null | undefined, deckId: string | null | undefined): DeckGame[] {
  if (!deckId) return [];
  const games: DeckGame[] = [];
  for (const match of matches ?? []) {
    const seat = match.players.find((player) => player.deck_id === deckId);
    if (!seat) continue;
    const won = Boolean(seat.is_winner) || match.winner_deck_id === deckId;
    const place = won ? 1 : seat.elimination_order != null && seat.elimination_order > 0 ? seat.elimination_order : null;
    games.push({
      id: match.id ?? null,
      day: statsDay(match.match_date),
      won,
      place,
      result: won ? 'Won' : place ? `${ordinal(place)} of ${match.players.length}` : 'Lost',
      pilot: seat.player_name ?? '',
      others: match.players
        .filter((player) => player !== seat)
        .map((player) => player.player_name ?? '')
        .filter(Boolean),
    });
  }
  return games;
}

// ---------------------------------------------------------------------------------------------
// Trends
// ---------------------------------------------------------------------------------------------

export interface StatsFigure {
  key: string;
  value: string;
  label: string;
}

export interface StatsOverviewInput {
  total_games?: number | null;
  unique_winners?: number | null;
  avg_duration_minutes?: number | null;
}

/** The pod's three figures: Games, Different winners, Average game. */
export function statsPodFigures(overview: StatsOverviewInput | null | undefined): StatsFigure[] {
  const minutes = overview?.avg_duration_minutes;
  return [
    { key: 'games', value: String(whole(overview?.total_games)), label: 'Games' },
    { key: 'winners', value: String(whole(overview?.unique_winners)), label: 'Different winners' },
    { key: 'length', value: minutes != null && minutes > 0 ? `${Math.round(minutes)}m` : '—', label: 'Average game' },
  ];
}

export interface StatsEloInput {
  history?: readonly { elo: number; change?: number | null; date?: string | null }[] | null;
  current_elo?: number | null;
}

export interface StatsEloPoint {
  /** 0 at the first game, 1 at the latest. */
  x: number;
  /** 0 at the top of the chart, 1 at the bottom. */
  y: number;
  elo: number;
  date: string;
}

export interface StatsEloChart {
  points: StatsEloPoint[];
  /** The axis: top, middle and bottom, each a round number. */
  ticks: { value: number; y: number }[];
  /** The highest point, when it is not also the latest. */
  peak: StatsEloPoint | null;
  /** The lowest point, when it is not also the latest. */
  low: StatsEloPoint | null;
  /** The highest and lowest the rating has been, with their days; null until it has moved. */
  range: { peak: StatsEloRangeEnd; low: StatsEloRangeEnd } | null;
  last: StatsEloPoint;
  /** Days under the chart: the first game, the middle one, the latest. */
  days: string[];
  current: number;
  /** What the latest game did to the rating. */
  change: number | null;
}

export interface StatsEloRangeEnd {
  elo: number;
  /** "Dec 4" */
  day: string;
}

const ELO_STEP = 50;

/** A player's Elo after each game as a line on a three-tick axis. Null with no rated games. */
export function statsEloChart(data: StatsEloInput | null | undefined): StatsEloChart | null {
  const history = (data?.history ?? []).filter((point) => Number.isFinite(point.elo));
  if (history.length === 0) return null;

  const values = history.map((point) => point.elo);
  const lowest = Math.min(...values);
  const highest = Math.max(...values);
  let low = Math.floor(lowest / ELO_STEP) * ELO_STEP;
  let high = Math.ceil(highest / ELO_STEP) * ELO_STEP;
  if (high === low) {
    high += ELO_STEP;
    low -= ELO_STEP;
  }
  // An even number of steps, so the middle tick is a round number too
  if (((high - low) / ELO_STEP) % 2 === 1) {
    if (high - highest <= lowest - low) high += ELO_STEP;
    else low -= ELO_STEP;
  }

  const points = history.map((point, index) => ({
    x: history.length === 1 ? 1 : index / (history.length - 1),
    y: (high - point.elo) / (high - low),
    elo: Math.round(point.elo),
    date: point.date ?? '',
  }));
  const last = points[points.length - 1];
  const top = points.reduce((best, point) => (point.elo > best.elo ? point : best), points[0]);
  const bottom = points.reduce((worst, point) => (point.elo < worst.elo ? point : worst), points[0]);

  const middle = points[Math.floor((points.length - 1) / 2)];
  const marks = points.length === 1 ? [last] : points.length === 2 ? [points[0], last] : [points[0], middle, last];

  const change = history[history.length - 1].change;
  return {
    points,
    ticks: [
      { value: high, y: 0 },
      { value: (high + low) / 2, y: 0.5 },
      { value: low, y: 1 },
    ],
    peak: top === last ? null : top,
    low: bottom === last || bottom.elo === top.elo ? null : bottom,
    range:
      top.elo === bottom.elo
        ? null
        : { peak: { elo: top.elo, day: statsDay(top.date) }, low: { elo: bottom.elo, day: statsDay(bottom.date) } },
    last,
    days: marks.map((point) => statsDay(point.date)),
    current: Math.round(data?.current_elo ?? last.elo),
    change: change != null && Number.isFinite(change) ? Math.round(change) : null,
  };
}

export interface StatsTableSize {
  size: number;
  /** "4 players" */
  label: string;
  games: number;
  wins: number;
  /** 0 to 100. */
  winRate: number;
  /** The table size the player wins most at. */
  best: boolean;
}

/** Win rate at each table size the player has sat at, smallest table first. */
export function statsTableSizes(
  performance: Record<string, { games?: number | null; wins?: number | null } | undefined> | null | undefined,
): StatsTableSize[] {
  const rows: StatsTableSize[] = Object.entries(performance ?? {})
    .map(([size, record]) => ({ size: Number(size), games: whole(record?.games), wins: whole(record?.wins) }))
    .filter((row) => Number.isFinite(row.size) && row.games > 0)
    .sort((a, b) => a.size - b.size)
    .map((row) => ({ ...row, label: `${row.size} players`, winRate: percentOf(row.wins, row.games), best: false }));
  const top = Math.max(0, ...rows.map((row) => row.winRate));
  const best = top > 0 ? rows.findIndex((row) => row.winRate === top) : -1;
  return rows.map((row, index) => (index === best ? { ...row, best: true } : row));
}

export interface StatsFirstSeatRow {
  key: 'first' | 'rest';
  /** "First" */
  label: string;
  games: number;
  /** 0 to 100. */
  winRate: number;
  /** The higher of the two. */
  best: boolean;
}

export interface StatsFirstSeat {
  rows: [StatsFirstSeatRow, StatsFirstSeatRow];
  /** Going first's win rate less the rest, in points. */
  gap: number;
}

/** How the player does going first against the games they did not: null until they have some of each. */
export function statsFirstSeat(
  stats:
    | {
        as_first?: { games?: number | null; wins?: number | null } | null;
        not_first?: { games?: number | null; wins?: number | null } | null;
      }
    | null
    | undefined,
): StatsFirstSeat | null {
  const row = (key: StatsFirstSeatRow['key'], label: string, record: { games?: number | null; wins?: number | null } | null | undefined) => {
    const games = whole(record?.games);
    return { key, label, games, winRate: percentOf(whole(record?.wins), games), best: false };
  };
  const first = row('first', 'First', stats?.as_first);
  const rest = row('rest', 'Not first', stats?.not_first);
  if (first.games === 0 || rest.games === 0) return null;
  const gap = first.winRate - rest.winRate;
  return {
    rows: [
      { ...first, best: gap > 0 },
      { ...rest, best: gap < 0 },
    ],
    gap,
  };
}

export interface StatsFinish {
  place: number;
  /** "1st" */
  label: string;
  count: number;
  /** 0 to 100. */
  percent: number;
}

/** Where a player finishes: the share of their games at each place, down to the last place they have taken. */
export function statsFinishSplit(
  distribution: Record<string, { count?: number | null } | undefined> | null | undefined,
): StatsFinish[] {
  const rows = Object.entries(distribution ?? {})
    .map(([place, entry]) => ({ place: Number(place), count: whole(entry?.count) }))
    .filter((row) => Number.isInteger(row.place) && row.place > 0)
    .sort((a, b) => a.place - b.place);
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  if (total === 0) return [];
  const lastTaken = Math.max(...rows.filter((row) => row.count > 0).map((row) => row.place));
  return rows
    .filter((row) => row.place <= lastTaken)
    .map((row) => ({ ...row, label: ordinal(row.place), percent: percentOf(row.count, total) }));
}

// ---------------------------------------------------------------------------------------------
// Decks
// ---------------------------------------------------------------------------------------------

export interface StatsTierInput {
  /** The deck's id; older servers group by name and send none. */
  deck_id?: string | null;
  name: string;
  games?: number | null;
  wins?: number | null;
  /** The server's Pilot Score tier: not read, the rows go by win rate. */
  tier?: string | null;
  players?: readonly string[] | null;
  colors?: readonly string[] | null;
}

export interface StatsTierArt {
  deck_id: string;
  deck_name: string;
  commander?: string | null;
  commander_image_url?: string | null;
}

export interface StatsTierDeck {
  /** Unique within the rows: the deck's id, or its name from an older server. */
  key: string;
  name: string;
  /** The deck's id, when the deck is on the pod's deck board. */
  deckId: string | null;
  art: string | null;
  commander: string | null;
  colors: string[];
  players: string[];
  games: number;
  wins: number;
}

export interface StatsTierRow {
  tier: TierLetter;
  /** The tier's win rates: "28–35%" */
  band: string;
  rarity: Rarity;
  decks: StatsTierDeck[];
}

const ALWAYS_SHOWN: readonly TierLetter[] = ['S', 'A', 'B', 'C'];

/**
 * The pod's decks in tier rows by their win rate over the season chosen, best first in each row. S to C
 * are always there; D gets a row only when it has decks in it. Decks with fewer than 5 games are left
 * out. Art and ids are joined in from the deck board by deck id, or by name when the answer carries
 * names alone (an older server).
 */
export function statsTierRows(decks: readonly StatsTierInput[] | null | undefined, art?: readonly StatsTierArt[] | null): StatsTierRow[] {
  const byId = new Map<string, StatsTierArt>();
  const byName = new Map<string, StatsTierArt>();
  for (const entry of art ?? []) {
    byId.set(entry.deck_id, entry);
    if (!byName.has(entry.deck_name)) byName.set(entry.deck_name, entry);
  }

  const rows = new Map<TierLetter, StatsTierDeck[]>();
  for (const deck of decks ?? []) {
    const games = whole(deck.games);
    if (games < WIN_RATE_TIER_MIN_GAMES) continue;
    const tier = getWinRateTier(whole(deck.wins) / games);
    const found = deck.deck_id ? byId.get(deck.deck_id) : byName.get(deck.name);
    const list = rows.get(tier) ?? [];
    list.push({
      key: deck.deck_id || deck.name,
      name: deck.name,
      deckId: found?.deck_id ?? null,
      art: found?.commander_image_url ?? null,
      commander: found?.commander ?? null,
      colors: [...(deck.colors ?? [])],
      players: [...(deck.players ?? [])],
      games: whole(deck.games),
      wins: whole(deck.wins),
    });
    rows.set(tier, list);
  }

  const row = (tier: TierLetter): StatsTierRow => ({
    tier,
    band: WIN_RATE_TIER_BANDS[tier],
    rarity: rarityForTier(tier),
    decks: (rows.get(tier) ?? []).sort((a, b) => b.wins / b.games - a.wins / a.games || b.games - a.games),
  });
  const result = ALWAYS_SHOWN.map(row);
  if (rows.get('D')?.length) result.push(row('D'));
  return result;
}

type StatsColourRecord = { games?: number | null; wins?: number | null } | undefined;

export interface StatsColourInput {
  by_color?: Record<string, StatsColourRecord> | null;
  by_color_count?: Record<string, StatsColourRecord> | null;
  meta_composition?: Record<string, { count?: number | null } | undefined> | null;
}

export interface StatsColourShare {
  color: IdentityColor;
  /** "Blue" */
  name: string;
  games: number;
  /** Share of the decks played that had the colour, 0 to 100. A two-colour deck counts for both. */
  percent: number;
}

const COLOUR_NAMES: [IdentityColor, string][] = [
  ['W', 'White'],
  ['U', 'Blue'],
  ['B', 'Black'],
  ['R', 'Red'],
  ['G', 'Green'],
  ['C', 'Colourless'],
];

/** The colours the pod played, most played first. */
export function statsColoursPlayed(stats: StatsColourInput | null | undefined): StatsColourShare[] {
  const seats = Object.values(stats?.by_color_count ?? {}).reduce((sum, entry) => sum + whole(entry?.games), 0);
  if (seats === 0) return [];
  const shares: StatsColourShare[] = [];
  for (const [color, name] of COLOUR_NAMES) {
    const games = color === 'C' ? whole(stats?.by_color_count?.Colorless?.games) : whole(stats?.by_color?.[color]?.games);
    if (games > 0) shares.push({ color, name, games, percent: percentOf(games, seats) });
  }
  // A stable sort: colours level on games stay in W U B R G order
  return shares.sort((a, b) => b.games - a.games);
}

export interface StatsWinRateRow {
  key: string;
  /** "Blue", "Mono" */
  label: string;
  /** The colour's letter, for its pip; absent on a row that is not one colour. */
  color?: IdentityColor;
  games: number;
  /** 0 to 100. */
  winRate: number;
  /** The highest win rate among rows with enough games to mean something. */
  best: boolean;
}

/** Below this many seats a row's win rate is too thin to call it the best. */
const BEST_MIN_GAMES = 3;

function markBest(rows: StatsWinRateRow[]): StatsWinRateRow[] {
  const counted = rows.filter((row) => row.games >= BEST_MIN_GAMES);
  const top = Math.max(0, ...counted.map((row) => row.winRate));
  const best = top > 0 ? rows.findIndex((row) => row.games >= BEST_MIN_GAMES && row.winRate === top) : -1;
  return rows.map((row, index) => (index === best ? { ...row, best: true } : row));
}

/** Win rate of the decks with each colour, best first. A two-colour deck counts for both. */
export function statsColourWinRates(stats: StatsColourInput | null | undefined): StatsWinRateRow[] {
  const rows: StatsWinRateRow[] = [];
  for (const [color, name] of COLOUR_NAMES) {
    if (color === 'C') continue;
    const record = stats?.by_color?.[color];
    const games = whole(record?.games);
    if (games > 0) rows.push({ key: color, label: name, color, games, winRate: percentOf(whole(record?.wins), games), best: false });
  }
  // A stable sort: colours level on win rate stay in W U B R G order
  return markBest(rows.sort((a, b) => b.winRate - a.winRate));
}

const COLOUR_COUNTS: [string, string][] = [
  ['Colorless', 'Colourless'],
  ['Mono', 'Mono'],
  ['2-Color', '2 colours'],
  ['3-Color', '3 colours'],
  ['4-Color', '4 colours'],
  ['5-Color', '5 colours'],
];

/** Win rate by how many colours a deck has, fewest first. */
export function statsColourCountWinRates(stats: StatsColourInput | null | undefined): StatsWinRateRow[] {
  const rows: StatsWinRateRow[] = [];
  for (const [key, label] of COLOUR_COUNTS) {
    const record = stats?.by_color_count?.[key];
    const games = whole(record?.games);
    if (games > 0) rows.push({ key, label, games, winRate: percentOf(whole(record?.wins), games), best: false });
  }
  return markBest(rows);
}

export interface StatsIdentityShare {
  /** The colours in W U B R G order, "C" for colourless: "WU" */
  colors: string;
  /** "Azorius" */
  name: string;
  count: number;
  /** Share of the decks played, 0 to 100. */
  percent: number;
  /** Its bar's length, 0 to 100, against the most played identity's. */
  bar: number;
}

/** The colour identities the pod plays most, as a share of every deck played. */
export function statsTopIdentities(stats: StatsColourInput | null | undefined, limit = 5): StatsIdentityShare[] {
  const entries = Object.entries(stats?.meta_composition ?? {}).map(([identity, entry]) => ({ identity, count: whole(entry?.count) }));
  const total = entries.reduce((sum, entry) => sum + entry.count, 0);
  if (total === 0) return [];
  const top = entries
    .filter((entry) => entry.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
  const most = top[0]?.count ?? 0;
  return top.map(({ identity, count }) => {
    const colors = identity === 'C' ? 'C' : identityColors(identity).join('');
    return {
      colors,
      name: colors === 'C' ? 'Colourless' : identityName(colors),
      count,
      percent: percentOf(count, total),
      bar: percentOf(count, most),
    };
  });
}

// ---------------------------------------------------------------------------------------------
// Combat
// ---------------------------------------------------------------------------------------------

export interface StatsKnockoutInput {
  player_id: string;
  player_name: string;
  avatar?: string | null;
  total_kills?: number | null;
}

export interface StatsKnockoutRow {
  id: string;
  name: string;
  avatar: string | null;
  knockouts: number;
  /** Against the leader's count, 0 to 1: the length of the row's bar. */
  share: number;
}

/** The knockout list: everyone with at least one, most first. */
export function statsKnockouts(leaders: readonly StatsKnockoutInput[] | null | undefined): StatsKnockoutRow[] {
  const rows = (leaders ?? [])
    .map((player) => ({ id: player.player_id, name: player.player_name, avatar: player.avatar ?? null, knockouts: whole(player.total_kills) }))
    .filter((row) => row.knockouts > 0)
    .sort((a, b) => b.knockouts - a.knockouts);
  const top = rows[0]?.knockouts ?? 0;
  return rows.map((row) => ({ ...row, share: top > 0 ? row.knockouts / top : 0 }));
}

export interface StatsKnockoutSeat {
  player_id: string;
  player_name?: string | null;
  eliminated_by_player_id?: string | null;
  elimination_type?: string | null;
}

export interface StatsKnockoutMatch {
  match_date?: string | null;
  players: readonly StatsKnockoutSeat[];
}

export interface StatsKnockoutTarget {
  id: string;
  name: string;
  count: number;
}

/**
 * Who each player knocks out most ("Mostly Owen"), counted from the games themselves the way
 * the combat figures count a knockout: a seat marked as a kill, with its killer named. `span`
 * keeps the count to a season's days (`YYYY-MM-DD`, both ends included). A tie goes to the
 * player knocked out most recently, given the games newest first.
 */
export function statsKnockoutTargets(
  matches: readonly StatsKnockoutMatch[] | null | undefined,
  span?: { start?: string | null; end?: string | null } | null,
): Record<string, StatsKnockoutTarget> {
  const counts = new Map<string, Map<string, StatsKnockoutTarget>>();
  for (const match of matches ?? []) {
    const day = (match.match_date ?? '').slice(0, 10);
    if (span?.start && day < span.start) continue;
    if (span?.end && day > span.end) continue;
    for (const seat of match.players) {
      const killer = seat.eliminated_by_player_id;
      if (seat.elimination_type !== 'kill' || !killer) continue;
      const victims = counts.get(killer) ?? new Map<string, StatsKnockoutTarget>();
      const entry = victims.get(seat.player_id) ?? { id: seat.player_id, name: seat.player_name ?? '', count: 0 };
      entry.count += 1;
      victims.set(seat.player_id, entry);
      counts.set(killer, victims);
    }
  }
  const targets: Record<string, StatsKnockoutTarget> = {};
  for (const [killer, victims] of counts) {
    // A Map keeps the order its keys were first set in, so the first of the highest is the most recent
    targets[killer] = [...victims.values()].reduce((most, entry) => (entry.count > most.count ? entry : most));
  }
  return targets;
}

// ---------------------------------------------------------------------------------------------
// Rivals
// ---------------------------------------------------------------------------------------------

export interface StatsMatchup {
  wins?: number | null;
  losses?: number | null;
  games?: number | null;
}

export interface StatsMatrixInput {
  players?: readonly { id: string; name: string }[] | null;
  matchups?: Record<string, Record<string, StatsMatchup | undefined> | undefined> | null;
}

export interface StatsMatrixCell {
  /** Games the row player won with the column player at the table. */
  wins: number;
  /** Games the column player won with the row player at the table. */
  losses: number;
  /** Games the two sat at together. */
  games: number;
  /**
   * Of the games one of the two won, the share the row player won, 0 to 100. Null until the
   * two have sat at STATS_MATRIX_MIN_GAMES games together and one of them has won one.
   */
  percent: number | null;
}

export interface StatsMatrix {
  /**
   * The players the matrix has a rate for, best overall first: rows and columns both follow
   * this order. Someone short of the games needed with everybody is left out until they have them.
   */
  players: { id: string; name: string }[];
  /** `cells[row][column]`, for every player of the answer; a player against themselves has no cell. */
  cells: Record<string, Record<string, StatsMatrixCell>>;
}

/** Games two players need together before the matrix gives their pairing a win rate. */
export const STATS_MATRIX_MIN_GAMES = 4;

/** The win-rate matrix: every player against every other, row against column. */
export function statsMatrix(data: StatsMatrixInput | null | undefined): StatsMatrix {
  const players = [...(data?.players ?? [])];
  const cells: Record<string, Record<string, StatsMatrixCell>> = {};
  const overall = new Map<string, { wins: number; decided: number }>();

  for (const row of players) {
    cells[row.id] = {};
    const tally = { wins: 0, decided: 0 };
    for (const column of players) {
      if (column.id === row.id) continue;
      const record = data?.matchups?.[row.id]?.[column.id];
      const wins = whole(record?.wins);
      const losses = whole(record?.losses);
      const games = whole(record?.games);
      const decided = wins + losses;
      cells[row.id][column.id] = {
        wins,
        losses,
        games,
        percent: games >= STATS_MATRIX_MIN_GAMES && decided > 0 ? percentOf(wins, decided) : null,
      };
      tally.wins += wins;
      tally.decided += decided;
    }
    overall.set(row.id, tally);
  }

  const share = (id: string) => {
    const tally = overall.get(id);
    return tally && tally.decided > 0 ? tally.wins / tally.decided : -1;
  };
  const rated = players.filter((player) => Object.values(cells[player.id]).some((cell) => cell.percent != null));
  rated.sort((a, b) => share(b.id) - share(a.id) || a.name.localeCompare(b.name));
  return { players: rated, cells };
}

/**
 * How strongly a matrix cell is tinted with the accent, 0 to 1 (25% and under is bare, 85% and
 * over is full), and whether its number then needs the inverse text colour to stay readable.
 * The night accent is bright, so dark numbers take over from a strength of 0.6; the day accent
 * is deep, and light numbers only read on it from 0.85.
 */
export function statsMatrixTint(percent: number | null | undefined, theme: 'night' | 'day' = 'night'): { strength: number; inverse: boolean } {
  if (percent == null || !Number.isFinite(percent)) return { strength: 0, inverse: false };
  const strength = Math.round(Math.min(1, Math.max(0, (percent - 25) / 60)) * 100) / 100;
  return { strength, inverse: strength >= (theme === 'day' ? 0.85 : 0.6) };
}

/**
 * The names that head the win-rate matrix: each player's first name, with the first letter
 * of the rest of their name added only where two players share a first name ("Chris B", "Chris L").
 */
export function statsMatrixNames(players: readonly { id: string; name: string }[]): Map<string, string> {
  const parts = players.map((player) => {
    const words = (player.name ?? '').trim().split(/\s+/).filter(Boolean);
    return { id: player.id, first: words[0] ?? '', rest: words.slice(1).join(' ') };
  });
  const count = new Map<string, number>();
  for (const part of parts) count.set(part.first.toLowerCase(), (count.get(part.first.toLowerCase()) ?? 0) + 1);
  const names = new Map<string, string>();
  for (const part of parts) {
    const shared = (count.get(part.first.toLowerCase()) ?? 0) > 1;
    const letter = part.rest ? Array.from(part.rest)[0].toUpperCase() : '';
    names.set(part.id, shared && letter ? `${part.first} ${letter}` : part.first || '?');
  }
  return names;
}

export interface StatsPartnerInput {
  player_id: string;
  player_name: string;
  avatar?: string | null;
  games_together?: number | null;
  my_wins?: number | null;
  their_wins?: number | null;
}

export interface StatsHeadToHead {
  id: string;
  name: string;
  avatar: string | null;
  games: number;
  mine: number;
  theirs: number;
}

/** You against each player you have sat with: in the matrix's order when given, otherwise most games first. */
export function statsHeadToHeads(partners: readonly StatsPartnerInput[] | null | undefined, order?: readonly string[] | null): StatsHeadToHead[] {
  const rank = (id: string) => {
    const at = (order ?? []).indexOf(id);
    return at === -1 ? Number.MAX_SAFE_INTEGER : at;
  };
  return (partners ?? [])
    .map((partner) => ({
      id: partner.player_id,
      name: partner.player_name,
      avatar: partner.avatar ?? null,
      games: whole(partner.games_together),
      mine: whole(partner.my_wins),
      theirs: whole(partner.their_wins),
    }))
    .sort((a, b) => rank(a.id) - rank(b.id) || b.games - a.games || a.name.localeCompare(b.name));
}

export interface StatsRival {
  id: string;
  name: string;
  avatar: string | null;
  games: number;
  /** Your wins in the games you played together. */
  mine: number;
  /** Their wins in those games. */
  theirs: number;
  /** Your win rate in those games, 0 to 100. */
  percent: number;
}

export interface StatsRivalHighlights {
  /** The player you win most often alongside (at least 4 games together, as the server counts). */
  bestPartner: StatsRival | null;
  /** The player who has beaten you most. */
  nemesis: StatsRival | null;
}

function rivalOf(partner: StatsPartnerInput | null | undefined): StatsRival | null {
  if (!partner?.player_id) return null;
  const games = whole(partner.games_together);
  const mine = whole(partner.my_wins);
  return {
    id: partner.player_id,
    name: partner.player_name,
    avatar: partner.avatar ?? null,
    games,
    mine,
    theirs: whole(partner.their_wins),
    percent: games > 0 ? percentOf(mine, games) : 0,
  };
}

/** Best partner and nemesis, as the games-together answer picks them. A nemesis who never beat you is no nemesis. */
export function statsRivalHighlights(
  data: { best_partner?: StatsPartnerInput | null; nemesis?: StatsPartnerInput | null } | null | undefined,
): StatsRivalHighlights {
  const nemesis = rivalOf(data?.nemesis);
  return { bestPartner: rivalOf(data?.best_partner), nemesis: nemesis && nemesis.theirs > 0 ? nemesis : null };
}

// ---------------------------------------------------------------------------------------------
// Insights
// ---------------------------------------------------------------------------------------------

/** The icons of the set an insight can wear. */
export type StatsInsightIcon = 'bolt' | 'pause' | 'medal' | 'crown' | 'swords' | 'timer' | 'stats';

const INSIGHT_ICONS: Record<string, StatsInsightIcon> = {
  flame: 'bolt',
  snowflake: 'pause',
  'trending-up': 'stats',
  star: 'medal',
  crown: 'crown',
  swords: 'swords',
  clock: 'timer',
  zap: 'bolt',
};

/** The icon for an insight, from the name the API gives it. */
export function statsInsightIcon(insight: { icon?: string | null } | null | undefined): StatsInsightIcon {
  return INSIGHT_ICONS[insight?.icon ?? ''] ?? 'stats';
}

/** How varied the pod's recent winners are, as a word for the 0 to 100 score. */
export function statsVarietyWord(score: number | null | undefined): string {
  const value = score ?? 0;
  if (value >= 80) return 'Excellent';
  if (value >= 60) return 'Good';
  if (value >= 40) return 'Fair';
  return 'Low';
}

/** "Today", "Yesterday", "3d ago"; a dash when the pod has not played. */
export function statsLastGame(daysSince: number | null | undefined): string {
  if (daysSince == null || !Number.isFinite(daysSince)) return '—';
  if (daysSince <= 0) return 'Today';
  if (daysSince === 1) return 'Yesterday';
  return `${Math.trunc(daysSince)}d ago`;
}

export interface StatsCalendarDay {
  date: string;
  count: number;
  /** The month, 1 to 12. */
  month: number;
}

export interface StatsCalendar<T extends StatsCalendarDay = StatsCalendarDay> {
  /** Columns of seven days, oldest first; the last may be short. */
  weeks: T[][];
  /** A label over the first whole week of each month. */
  months: { label: string; week: number }[];
  /** Games on the busiest day. */
  max: number;
}

/** The play calendar as week columns with month labels. */
export function statsCalendar<T extends StatsCalendarDay>(days: readonly T[] | null | undefined): StatsCalendar<T> {
  const weeks: T[][] = [];
  const months: { label: string; week: number }[] = [];
  let max = 0;
  let lastMonth = -1;
  (days ?? []).forEach((day, index) => {
    const week = Math.floor(index / 7);
    if (!weeks[week]) weeks[week] = [];
    weeks[week].push(day);
    if (day.count > max) max = day.count;
    if (day.month !== lastMonth) {
      // A month that starts mid-week is labelled over its first whole week
      months.push({ label: MONTHS[day.month - 1] ?? '', week: index % 7 === 0 ? week : week + 1 });
      lastMonth = day.month;
    }
  });
  return { weeks, months: months.filter((month) => month.week < weeks.length), max };
}

/** How full a calendar day is drawn, 0 (no games) to 4 (the busiest days). */
export function statsCalendarLevel(count: number, max: number): 0 | 1 | 2 | 3 | 4 {
  if (!(count > 0)) return 0;
  const share = Math.min(count / Math.max(max, 1), 1);
  if (share <= 0.25) return 1;
  if (share <= 0.5) return 2;
  if (share <= 0.75) return 3;
  return 4;
}
