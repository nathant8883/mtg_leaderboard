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
// Shape: every trait against the pod, in the spread of the pod's lists
// ---------------------------------------------------------------------------------------------

type TraitKey = 'speed' | 'list' | keyof StyleCounts;

interface Trait {
  key: TraitKey;
  label: string;
  /** Said when they sit above the pod, and below it */
  more: string;
  less: string;
  /** How the number reads; speed has none */
  format: 'one' | 'percent' | null;
}

const TRAITS: Trait[] = [
  { key: 'speed', label: 'Speed', more: 'Faster', less: 'Slower', format: null },
  { key: 'list', label: 'Deck list', more: 'Higher Deck list', less: 'Lower Deck list', format: 'one' },
  { key: 'game_changers', label: 'Game Changers', more: 'More Game Changers', less: 'Fewer Game Changers', format: 'one' },
  { key: 'combos', label: 'Combos', more: 'More combos', less: 'Fewer combos', format: 'one' },
  { key: 'combo_odds', label: 'Combo by turn 6', more: 'More early combos', less: 'Fewer early combos', format: 'percent' },
  { key: 'fast_mana', label: 'Fast mana', more: 'More fast mana', less: 'Less fast mana', format: 'one' },
  { key: 'tutors', label: 'Tutors', more: 'More tutors', less: 'Fewer tutors', format: 'one' },
  { key: 'interaction', label: 'Interaction', more: 'More interaction', less: 'Less interaction', format: 'one' },
  { key: 'free_interaction', label: 'Free interaction', more: 'More free interaction', less: 'Less free interaction', format: 'one' },
  { key: 'draw_engines', label: 'Card draw', more: 'More card draw', less: 'Less card draw', format: 'one' },
  { key: 'ramp', label: 'Cheap ramp', more: 'More ramp', less: 'Less ramp', format: 'one' },
  { key: 'curve', label: 'Curve', more: 'Higher curve', less: 'Lower curve', format: 'one' },
];

/** The Shape's spokes, clockwise from the top. */
export const SHAPE_SPOKES: readonly TraitKey[] = [
  'speed', 'list', 'game_changers', 'combo_odds', 'tutors', 'interaction', 'free_interaction', 'draw_engines', 'ramp', 'curve',
];

/** The Shape's geometry, as parts of its radius: the pod's ring, one spread of the pod's lists, the least a point sits out. */
export const SHAPE_RING = 52 / 92;
export const SHAPE_SD = 36 / 92;
export const SHAPE_MIN = 12 / 92;

function playerValue(decks: readonly StyleDeck[], key: TraitKey): number | null {
  if (key === 'speed') return average(decks.map((d) => d.speed));
  if (key === 'list') return average(decks.map((d) => d.list));
  return average(decks.map((d) => d.counts[key]).filter((v): v is number => v != null));
}

function podSpread(pod: NonNullable<PlayerStyle['pod']>, key: TraitKey): StyleSpread | null {
  if (key === 'speed') return pod.speed;
  if (key === 'list') return pod.list;
  return pod.counts[key];
}

function traitText(trait: Trait, value: number): string {
  if (trait.format === 'percent') return `${Math.round(value * 100)}%`;
  return trait.format === 'one' ? value.toFixed(1) : '';
}

interface TraitRead {
  trait: Trait;
  theirs: number;
  mine: number | null;
  spread: StyleSpread;
  /** How far theirs sits from the pod's average, in the spread of the pod's lists */
  lean: number;
  mineLean: number | null;
}

function traitReads(style: PlayerStyle, mine: PlayerStyle | null): TraitRead[] {
  const pod = style.pod;
  if (!pod || style.decks.length === 0) return [];
  const viewer = mine && mine.player_id !== style.player_id && mine.decks.length > 0 ? mine : null;
  return TRAITS.flatMap((trait) => {
    const spread = podSpread(pod, trait.key);
    const theirs = playerValue(style.decks, trait.key);
    if (!spread || theirs == null) return [];
    const own = viewer ? playerValue(viewer.decks, trait.key) : null;
    const lean = (value: number) => (spread.sd > 0 ? (value - spread.mean) / spread.sd : 0);
    return [{ trait, theirs, mine: own, spread, lean: lean(theirs), mineLean: own == null ? null : lean(own) }];
  });
}

export interface ShapeSpoke {
  key: TraitKey;
  label: string;
  /** Their number, as the spoke's label shows it ('' for Speed) */
  value: string;
  /** Out from the centre, as a part of the radius: the pod's ring is SHAPE_RING */
  theirs: number;
  mine: number | null;
  /** One of the three traits furthest from the pod */
  standout: boolean;
}

/** Where a lean puts a point on its spoke. */
export function shapeReach(lean: number): number {
  return Math.min(1, Math.max(SHAPE_MIN, SHAPE_RING + lean * SHAPE_SD));
}

/** Every spoke of the Shape, theirs and (on someone else's page) the viewer's; empty without listed decks. */
export function styleShape(style: PlayerStyle, mine: PlayerStyle | null): ShapeSpoke[] {
  const reads = traitReads(style, mine);
  const standouts = new Set(styleStandouts(style, mine).map((row) => row.key));
  return SHAPE_SPOKES.flatMap((key) => {
    const read = reads.find((r) => r.trait.key === key);
    if (!read) return [];
    return [{
      key,
      label: read.trait.label,
      value: traitText(read.trait, read.theirs),
      theirs: shapeReach(read.lean),
      mine: read.mineLean == null ? null : shapeReach(read.mineLean),
      standout: standouts.has(key),
    }];
  });
}

export interface StyleStandout {
  key: TraitKey;
  /** "More card draw", "Lower curve" */
  words: string;
  up: boolean;
  theirs: string;
  mine: string | null;
  pod: string;
}

/** The three traits with numbers that sit furthest from the pod, in the spread of the pod's lists. */
export function styleStandouts(style: PlayerStyle, mine: PlayerStyle | null, count = 3): StyleStandout[] {
  return traitReads(style, mine)
    .filter((read) => read.trait.format != null && read.lean !== 0)
    .sort((a, b) => Math.abs(b.lean) - Math.abs(a.lean))
    .slice(0, count)
    .map((read) => ({
      key: read.trait.key,
      words: read.lean > 0 ? read.trait.more : read.trait.less,
      up: read.lean > 0,
      theirs: traitText(read.trait, read.theirs),
      mine: read.mine == null ? null : traitText(read.trait, read.mine),
      pod: traitText(read.trait, read.spread.mean),
    }));
}

/** The Decks ring: each colour's share of their decks' colours, from the top clockwise, as parts of the circle. */
export function styleColourRing(decks: readonly StyleDeck[]): { color: string; count: number; start: number; end: number }[] {
  const colours = styleColours(decks).filter((c) => c.count > 0);
  const total = colours.reduce((sum, c) => sum + c.count, 0);
  let at = 0;
  return colours.map((c) => {
    const start = at;
    at += c.count / total;
    return { ...c, start, end: at };
  });
}
