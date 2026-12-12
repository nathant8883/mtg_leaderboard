// ---------------------------------------------------------------------------------------------
// The Style tab: how a player builds, from their listed decks alone, each deck counted once
// ---------------------------------------------------------------------------------------------

import { getColorIdentityName as identityName, sortManaColors } from '../utils/manaColors';

export type StyleStrategy = 'combo' | 'control' | 'creatures' | 'big_mana' | 'midrange';

/** A list's Construction counts (for the pod, an average per list), its combo odds by turn 6 and its curve. */
export interface StyleCounts {
  game_changers: number | null;
  combos: number | null;
  fast_mana: number | null;
  tutors: number | null;
  interaction: number | null;
  free_interaction: number | null;
  draw_engines: number | null;
  ramp: number | null;
  combo_odds: number | null;
  curve: number | null;
}

export interface StyleDeck {
  deck_id: string;
  deck_name: string;
  /** 0 to 1, from the list */
  speed: number;
  /** 0 to 1, from the list */
  interaction: number;
  strategy: StyleStrategy;
  colors: string[];
  bracket: number | null;
  /** Its Deck list score, 1 to 10 */
  list: number;
  counts: StyleCounts;
}

export interface StyleSpread {
  mean: number;
  sd: number;
  min: number;
  max: number;
}

/** `GET /power/style/{player_id}` */
export interface PlayerStyle {
  player_id: string;
  decks: StyleDeck[];
  pod: {
    decks: number;
    speed: StyleSpread;
    interaction: StyleSpread;
    list: StyleSpread;
    /** Each count's spread over the pod's listed decks */
    counts: Record<keyof StyleCounts, StyleSpread | null>;
  } | null;
}

export const STRATEGY_LABELS: Record<StyleStrategy, string> = {
  combo: 'Combo',
  control: 'Control',
  creatures: 'Creatures',
  big_mana: 'Big mana',
  midrange: 'Midrange',
};

/** Ties go to the earlier word, so Midrange, the catch-all, only leads when it has the most decks outright. */
const STRATEGY_ORDER: StyleStrategy[] = ['combo', 'control', 'creatures', 'big_mana', 'midrange'];

/** How far a player's average must sit from the pod's, in the spread of the pod's decks, to read Fast or Slow. */
export const STYLE_LEAN = 0.5;

const average = (values: number[]): number | null => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null);

/** A player's average over their listed decks; null with none. */
export function styleAverage(decks: readonly StyleDeck[], key: 'speed' | 'interaction'): number | null {
  return average(decks.map((deck) => deck[key]));
}

/** Where a value sits on a line that runs from the pod's lowest list to its highest, 0 to 1. */
export function styleLinePlace(value: number, spread: StyleSpread): number {
  if (!(spread.max > spread.min)) return 0.5;
  return Math.min(1, Math.max(0, (value - spread.min) / (spread.max - spread.min)));
}

/** A line of the Style section: their dot, the viewer's (on someone else's page), and the pod's average. */
export interface StyleLine {
  key: 'speed' | 'interaction';
  label: string;
  low: string;
  high: string;
  theirs: number;
  mine: number | null;
  pod: number;
}

/** Speed and Interaction; empty without listed decks. `mine` is the viewer's own style on someone else's page. */
export function styleLines(style: PlayerStyle, mine: PlayerStyle | null): StyleLine[] {
  const pod = style.pod;
  if (!pod || style.decks.length === 0) return [];
  const words = { speed: ['Speed', 'Slow', 'Fast'], interaction: ['Interaction', 'Light', 'Heavy'] } as const;
  return (['speed', 'interaction'] as const).map((key) => {
    const theirs = styleAverage(style.decks, key)!;
    const own = mine && mine.player_id !== style.player_id ? styleAverage(mine.decks, key) : null;
    return {
      key,
      label: words[key][0],
      low: words[key][1],
      high: words[key][2],
      theirs: styleLinePlace(theirs, pod[key]),
      mine: own == null ? null : styleLinePlace(own, pod[key]),
      pod: styleLinePlace(pod[key].mean, pod[key]),
    };
  });
}

/** Fast or Slow when their average leans from the pod's by half a spread or more; null in the middle. */
export function styleSpeedWord(style: PlayerStyle): 'Fast' | 'Slow' | null {
  const speed = styleAverage(style.decks, 'speed');
  const pod = style.pod?.speed;
  if (speed == null || !pod || !(pod.sd > 0)) return null;
  const lean = (speed - pod.mean) / pod.sd;
  return lean >= STYLE_LEAN ? 'Fast' : lean <= -STYLE_LEAN ? 'Slow' : null;
}

export interface StyleStrategyCount {
  key: StyleStrategy;
  label: string;
  count: number;
}

/** Decks per strategy word, most first; ties in the order Combo, Control, Creatures, Big mana, Midrange. */
export function styleStrategies(decks: readonly StyleDeck[]): StyleStrategyCount[] {
  return STRATEGY_ORDER.map((key) => ({ key, label: STRATEGY_LABELS[key], count: decks.filter((d) => d.strategy === key).length }))
    .filter((row) => row.count > 0)
    .sort((a, b) => b.count - a.count || STRATEGY_ORDER.indexOf(a.key) - STRATEGY_ORDER.indexOf(b.key));
}

const COLOUR_WORDS: Record<string, string> = { W: 'white', U: 'blue', B: 'black', R: 'red', G: 'green' };

/** "Blue-black", "Mono-green", "Colourless", "Five-colour". */
export function colourWords(colors: readonly string[]): string {
  const sorted = sortManaColors([...new Set(colors)].filter((c) => c in COLOUR_WORDS));
  if (sorted.length === 0) return 'Colourless';
  if (sorted.length === 5) return 'Five-colour';
  const text = sorted.length === 1 ? `mono-${COLOUR_WORDS[sorted[0]]}` : sorted.map((c) => COLOUR_WORDS[c]).join('-');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export interface StyleIdentity {
  /** WUBRG order */
  colors: string[];
  /** "Dimir", "Mono-Blue", "Colourless" */
  name: string;
  count: number;
  of: number;
}

/** Their most common colour identity across their listed decks; ties go to the fewer colours, then WUBRG order. */
export function styleIdentity(decks: readonly StyleDeck[]): StyleIdentity | null {
  if (decks.length === 0) return null;
  const counts = new Map<string, { colors: string[]; count: number }>();
  for (const deck of decks) {
    const colors = sortManaColors([...new Set(deck.colors)].filter((c) => c in COLOUR_WORDS));
    const key = colors.join('');
    counts.set(key, { colors, count: (counts.get(key)?.count ?? 0) + 1 });
  }
  const order = 'WUBRG';
  const rank = (colors: string[]) => colors.map((c) => order.indexOf(c));
  const [top] = [...counts.values()].sort((a, b) => {
    if (b.count !== a.count) return b.count - a.count;
    if (a.colors.length !== b.colors.length) return a.colors.length - b.colors.length;
    const [ra, rb] = [rank(a.colors), rank(b.colors)];
    for (let i = 0; i < ra.length; i++) if (ra[i] !== rb[i]) return ra[i] - rb[i];
    return 0;
  });
  return { colors: top.colors, name: top.colors.length === 0 ? 'Colourless' : identityName(top.colors.join('')), count: top.count, of: decks.length };
}

/** How many of their listed decks carry each colour, in WUBRG order. */
export function styleColours(decks: readonly StyleDeck[]): { color: string; count: number }[] {
  return ['W', 'U', 'B', 'R', 'G'].map((color) => ({ color, count: decks.filter((d) => d.colors.includes(color)).length }));
}

/** "Bracket 3–4", "Bracket 2"; null when no listed deck has one. */
export function styleBrackets(decks: readonly StyleDeck[]): string | null {
  const brackets = decks.map((d) => d.bracket).filter((b): b is number => b != null);
  if (brackets.length === 0) return null;
  const [low, high] = [Math.min(...brackets), Math.max(...brackets)];
  return low === high ? `Bracket ${low}` : `Bracket ${low}–${high}`;
}

/** The read across the top: "Fast combo", or the strategy alone when Speed doesn't lean; and the line under it,
 *  their most common colours and their brackets. Null without listed decks. */
export function styleRead(style: PlayerStyle): { title: string; sub: string } | null {
  const [main] = styleStrategies(style.decks);
  if (!main) return null;
  const speed = styleSpeedWord(style);
  const title = speed ? `${speed} ${main.label.toLowerCase()}` : main.label;
  const identity = styleIdentity(style.decks);
  const sub = [identity ? colourWords(identity.colors) : null, styleBrackets(style.decks)].filter(Boolean).join(' · ');
  return { title, sub };
}

// ---------------------------------------------------------------------------------------------
// Power and Construction: the lists' scores and counts against the pod's
// ---------------------------------------------------------------------------------------------

export interface StylePower {
  /** Their average Deck list score */
  theirs: number;
  /** The viewer's, on someone else's page */
  mine: number | null;
  pod: number;
  /** The lowest and highest of their decks' list scores */
  low: number;
  high: number;
}

/** Their average Deck list score and its range, against the pod's average; null without listed decks. */
export function stylePower(style: PlayerStyle, mine: PlayerStyle | null): StylePower | null {
  if (!style.pod || style.decks.length === 0) return null;
  const scores = style.decks.map((deck) => deck.list);
  const own = mine && mine.player_id !== style.player_id && mine.decks.length > 0 ? average(mine.decks.map((d) => d.list)) : null;
  return { theirs: average(scores)!, mine: own, pod: style.pod.list.mean, low: Math.min(...scores), high: Math.max(...scores) };
}

const CONSTRUCTION_ROWS: { key: keyof StyleCounts; label: string; percent?: boolean }[] = [
  { key: 'game_changers', label: 'Game Changers' },
  { key: 'combos', label: 'Combos' },
  { key: 'combo_odds', label: 'Combo by turn 6', percent: true },
  { key: 'fast_mana', label: 'Fast mana' },
  { key: 'tutors', label: 'Tutors' },
  { key: 'interaction', label: 'Interaction' },
  { key: 'free_interaction', label: 'Free interaction' },
  { key: 'draw_engines', label: 'Card draw' },
  { key: 'ramp', label: 'Cheap ramp' },
  { key: 'curve', label: 'Curve' },
];

export interface StyleConstructionRow {
  key: keyof StyleCounts;
  label: string;
  theirs: string;
  mine: string | null;
  pod: string;
  /** On a track from the pod's lowest list to its highest, 0 to 1 */
  theirsPlace: number;
  minePlace: number | null;
  podPlace: number;
  /** Nobody here has any, and the pod barely does: drawn faint */
  dim: boolean;
}

function countAverage(decks: readonly StyleDeck[], key: keyof StyleCounts): number | null {
  return average(decks.map((deck) => deck.counts[key]).filter((v): v is number => v != null));
}

/** Each Construction count: their average per list, the viewer's on someone else's page, and the pod's, placed on
 *  a track from the pod's lowest list to its highest. A row the pod has no figure for is left out. */
export function styleConstruction(style: PlayerStyle, mine: PlayerStyle | null): StyleConstructionRow[] {
  const pod = style.pod;
  if (!pod || style.decks.length === 0) return [];
  const viewer = mine && mine.player_id !== style.player_id && mine.decks.length > 0 ? mine : null;
  return CONSTRUCTION_ROWS.flatMap(({ key, label, percent }) => {
    const spread = pod.counts[key];
    const theirs = countAverage(style.decks, key);
    if (!spread || theirs == null) return [];
    const own = viewer ? countAverage(viewer.decks, key) : null;
    const text = (value: number) => (percent ? `${Math.round(value * 100)}%` : value.toFixed(1));
    return [{
      key,
      label,
      theirs: text(theirs),
      mine: own == null ? null : text(own),
      pod: text(spread.mean),
      theirsPlace: styleLinePlace(theirs, spread),
      minePlace: own == null ? null : styleLinePlace(own, spread),
      podPlace: styleLinePlace(spread.mean, spread),
      dim: theirs === 0 && (own ?? 0) === 0 && spread.mean < 0.5,
    }];
  });
}
