/**
 * Everyone: what the whole of Pod Pal is playing, for a player with no pod yet. Used by both the
 * web and the native app.
 *
 * Reads GET /everyone/ structurally (the generated client's types fit). Rates, shares and averages
 * only: the answer has no names but commanders' and no counts. Nothing names a colour; rows are
 * keyed by mana letter and rank wears a rarity.
 */
import { identityColors, type IdentityColor } from '../utils/identity';
import type { ManaColor } from '../utils/manaColors';
import { rarityForPlace, type Rarity } from '../utils/rarity';
import { lengthLabel } from './nights';
import { BRACKETS, type StatsFigure } from './stats';

export interface EveryoneCommanderInput {
  name: string;
  image_url?: string | null;
  colors?: readonly string[] | null;
  /** 0 to 100 */
  win_rate?: number | null;
}

export interface EveryoneColourInput {
  color: string;
  /** 0 to 100; null when no seat had the colour */
  win_rate?: number | null;
  /** Of the colour mix, 0 to 100 */
  share?: number | null;
}

export interface EveryoneBracketInput {
  bracket: number;
  /** Of the decks played that have a bracket, 0 to 100 */
  share?: number | null;
}

export interface EveryoneInput {
  average_minutes?: number | null;
  first_seat_win_rate?: number | null;
  average_table?: number | null;
  commanders?: readonly EveryoneCommanderInput[] | null;
  colors?: readonly EveryoneColourInput[] | null;
  brackets?: readonly EveryoneBracketInput[] | null;
}

const COLOURS: [ManaColor, string][] = [
  ['W', 'White'],
  ['U', 'Blue'],
  ['B', 'Black'],
  ['R', 'Red'],
  ['G', 'Green'],
];

function known(value: number | null | undefined): value is number {
  return value != null && Number.isFinite(value);
}

function percent(value: number | null | undefined): number {
  return known(value) && value > 0 ? Math.round(value) : 0;
}

/** The figures row: Average game, First seat wins, Average table. A figure the answer has no value for is left out. */
export function everyoneFigures(data: EveryoneInput | null | undefined): StatsFigure[] {
  const figures: StatsFigure[] = [];
  const minutes = data?.average_minutes;
  if (known(minutes) && minutes > 0) figures.push({ key: 'length', value: lengthLabel(minutes), label: 'Average game' });
  const firstSeat = data?.first_seat_win_rate;
  if (known(firstSeat)) figures.push({ key: 'firstSeat', value: `${percent(firstSeat)}%`, label: 'First seat wins' });
  const table = data?.average_table;
  if (known(table) && table > 0) figures.push({ key: 'table', value: table.toFixed(1), label: 'Average table' });
  return figures;
}

export interface EveryoneTile {
  /** 1-based */
  rank: number;
  /** The rank's gem: 1 mythic, 2 rare, 3 uncommon, the rest common */
  rarity: Rarity;
  name: string;
  /** Art crop */
  imageUrl: string | null;
  /** W U B R G order, a single C for a colourless commander */
  colors: IdentityColor[];
  /** Whole percent, 0 to 100 */
  percent: number;
  /** "29%" */
  winRate: string;
}

/** Most played: the commanders in the order the answer ranks them. */
export function everyoneTiles(data: EveryoneInput | null | undefined): EveryoneTile[] {
  return (data?.commanders ?? []).map((commander, index) => ({
    rank: index + 1,
    rarity: rarityForPlace(index + 1),
    name: commander.name,
    imageUrl: commander.image_url ?? null,
    colors: identityColors(commander.colors),
    percent: percent(commander.win_rate),
    winRate: `${percent(commander.win_rate)}%`,
  }));
}

export interface EveryoneColourRow {
  color: ManaColor;
  /** "Blue" */
  name: string;
  /** Whole percent, 0 to 100 */
  winRate: number;
  /** "28%" */
  winRateText: string;
  /** Its bar's length, 0 to 1, against the best colour's win rate */
  bar: number;
}

/** Win rate by colour, W U B R G. A colour nobody played is left out. */
export function everyoneColourRows(data: EveryoneInput | null | undefined): EveryoneColourRow[] {
  const byColour = new Map((data?.colors ?? []).map((entry) => [entry.color, entry]));
  const rows = COLOURS.flatMap(([color, name]) => {
    const rate = byColour.get(color)?.win_rate;
    return known(rate) ? [{ color, name, rate }] : [];
  });
  const best = Math.max(0, ...rows.map((row) => row.rate));
  return rows.map(({ color, name, rate }) => ({
    color,
    name,
    winRate: percent(rate),
    winRateText: `${percent(rate)}%`,
    bar: best > 0 ? Math.max(0, rate) / best : 0,
  }));
}

export interface EveryoneMixSegment {
  color: ManaColor;
  /** As sent, 0 to 100: the segment's weight */
  share: number;
  /** Whole percent, for its label */
  percent: number;
}

/** The colour mix, largest share first. A colour with no share is left out. */
export function everyoneColourMix(data: EveryoneInput | null | undefined): EveryoneMixSegment[] {
  const byColour = new Map((data?.colors ?? []).map((entry) => [entry.color, entry]));
  const segments = COLOURS.flatMap(([color]) => {
    const share = byColour.get(color)?.share;
    return known(share) && share > 0 ? [{ color, share, percent: percent(share) }] : [];
  });
  // A stable sort: colours level on share stay in W U B R G order
  return segments.sort((a, b) => b.share - a.share);
}

export interface EveryoneBracketCell {
  /** 1 to 5 */
  bracket: number;
  /** Whole percent */
  percent: number;
  /** "44%" */
  text: string;
  /** Its bar's height, 0 to 1, against the largest */
  bar: number;
  /** The largest; the lowest bracket on a tie, none when all are 0 */
  lit: boolean;
}

/** Brackets 1 to 5, each with its share of the decks played. */
export function everyoneBrackets(data: EveryoneInput | null | undefined): EveryoneBracketCell[] {
  const byBracket = new Map((data?.brackets ?? []).map((entry) => [entry.bracket, entry.share]));
  const shares = BRACKETS.map((bracket) => {
    const share = byBracket.get(bracket);
    return known(share) && share > 0 ? share : 0;
  });
  const top = Math.max(0, ...shares);
  const lit = top > 0 ? shares.indexOf(top) : -1;
  return BRACKETS.map((bracket, index) => ({
    bracket,
    percent: percent(shares[index]),
    text: `${percent(shares[index])}%`,
    bar: top > 0 ? shares[index] / top : 0,
    lit: index === lit,
  }));
}
