// ---------------------------------------------------------------------------------------------
// The Style tab: how a player builds, from their listed decks alone, each deck counted once
// ---------------------------------------------------------------------------------------------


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
  commander_image_url: string | null;
  /** The 99 by type */
  types: StyleTypes;
  /** The share its commander's page counts as on-theme, 0 to 1 */
  synergy: number | null;
  /** Its Salt Sum */
  salt: number | null;
}

export type StyleTypeKey = 'lands' | 'creatures' | 'spells' | 'artifacts' | 'enchantments' | 'planeswalkers';
export type StyleTypes = Record<StyleTypeKey, number>;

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
    types: Record<StyleTypeKey, StyleSpread>;
    synergy: StyleSpread | null;
    salt: StyleSpread | null;
    /** Every listed deck's Salt Sum, lowest first */
    salts: number[];
  } | null;
  /** The saltiest card across their lists */
  saltiest?: { name: string; scryfall_id: string | null; salt: number; decks: number } | null;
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

/** How many of their listed decks carry each colour, in WUBRG order. */
export function styleColours(decks: readonly StyleDeck[]): { color: string; count: number }[] {
  return ['W', 'U', 'B', 'R', 'G'].map((color) => ({ color, count: decks.filter((d) => d.colors.includes(color)).length }));
}

export function styleRead(style: PlayerStyle): { title: string } | null {
  const [main] = styleStrategies(style.decks);
  if (!main) return null;
  const speed = styleSpeedWord(style);
  const title = speed ? `${speed} ${main.label.toLowerCase()}` : main.label;
  return { title };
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

// ---------------------------------------------------------------------------------------------
// From the lists: the commanders, the 99 by type, synergy and salt
// ---------------------------------------------------------------------------------------------

const viewerOf = (style: PlayerStyle, mine: PlayerStyle | null) =>
  mine && mine.player_id !== style.player_id && mine.decks.length > 0 ? mine : null;

/** The commanders' art under the read, up to `most`, and how many more there are. */
export function styleCommanders(decks: readonly StyleDeck[], most = 7): { arts: { deckId: string; url: string }[]; more: number } {
  const all = decks.flatMap((d) => (d.commander_image_url ? [{ deckId: d.deck_id, url: d.commander_image_url }] : []));
  return { arts: all.slice(0, most), more: Math.max(0, all.length - most) };
}

export const STYLE_TYPES: readonly { key: StyleTypeKey; label: string }[] = [
  { key: 'lands', label: 'Lands' },
  { key: 'creatures', label: 'Creatures' },
  { key: 'spells', label: 'Instants, sorceries' },
  { key: 'artifacts', label: 'Artifacts' },
  { key: 'enchantments', label: 'Enchantments' },
  { key: 'planeswalkers', label: 'Planeswalkers' },
];

function averageTypes(decks: readonly StyleDeck[]): StyleTypes {
  return Object.fromEntries(STYLE_TYPES.map(({ key }) => [key, average(decks.map((d) => d.types[key])) ?? 0])) as StyleTypes;
}

/** 99 squares shared out by type, largest remainders first, in the types' order. */
export function typeCells(types: StyleTypes): StyleTypeKey[] {
  const total = STYLE_TYPES.reduce((sum, { key }) => sum + types[key], 0);
  if (total <= 0) return [];
  const exact = STYLE_TYPES.map(({ key }) => (types[key] / total) * 99);
  const counts = exact.map(Math.floor);
  const order = exact.map((_, i) => i).sort((a, b) => exact[b] - Math.floor(exact[b]) - (exact[a] - Math.floor(exact[a])) || a - b);
  for (const i of order.slice(0, 99 - counts.reduce((a, b) => a + b, 0))) counts[i] += 1;
  return STYLE_TYPES.flatMap(({ key }, i) => Array<StyleTypeKey>(counts[i]).fill(key));
}

export interface StyleTypeRow {
  key: StyleTypeKey;
  label: string;
  theirs: string;
  mine: string | null;
  pod: string;
  /** Theirs less the pod's, when it's a card or more: "+5.7", "−6.2" */
  difference: string | null;
  up: boolean;
}

/** In the 99: their average list by type against the pod's, and the viewer's on someone else's page. */
export function styleTypes(style: PlayerStyle, mine: PlayerStyle | null): { rows: StyleTypeRow[]; theirs: StyleTypeKey[]; mine: StyleTypeKey[] | null } | null {
  const pod = style.pod;
  if (!pod || style.decks.length === 0) return null;
  const viewer = viewerOf(style, mine);
  const theirs = averageTypes(style.decks);
  const own = viewer ? averageTypes(viewer.decks) : null;
  const rows = STYLE_TYPES.map(({ key, label }) => {
    const gap = theirs[key] - pod.types[key].mean;
    return {
      key,
      label,
      theirs: theirs[key].toFixed(1),
      mine: own ? own[key].toFixed(1) : null,
      pod: pod.types[key].mean.toFixed(1),
      difference: Math.abs(gap) >= 1 ? `${gap > 0 ? '+' : '−'}${Math.abs(gap).toFixed(1)}` : null,
      up: gap > 0,
    };
  });
  return { rows, theirs: typeCells(theirs), mine: own ? typeCells(own) : null };
}

/** Synergy on the dial: every place runs 0 (the pod's least on-theme list) to 1 (its most on-theme). */
export interface StyleSynergy {
  /** Each deck, lowest first */
  decks: { deckId: string; art: string | null; place: number }[];
  theirs: number;
  mine: number | null;
  /** The viewer's decks, on someone else's page */
  mineDecks: number[];
  pod: number;
}

/** Synergy: each deck on a dial from the pod's least on-theme list to its most, their average and the pod's. */
export function styleSynergy(style: PlayerStyle, mine: PlayerStyle | null): StyleSynergy | null {
  const pod = style.pod?.synergy;
  const values = style.decks.flatMap((d) => (d.synergy == null ? [] : [{ deckId: d.deck_id, art: d.commander_image_url, value: d.synergy }]));
  if (!pod || values.length === 0) return null;
  const place = (value: number) => styleBetween(value, pod.min, pod.max);
  const viewer = viewerOf(style, mine);
  const mineValues = viewer ? viewer.decks.flatMap((d) => (d.synergy == null ? [] : [d.synergy])) : [];
  const own = average(mineValues);
  return {
    decks: values.sort((a, b) => a.value - b.value).map((d) => ({ deckId: d.deckId, art: d.art, place: place(d.value) })),
    theirs: place(average(values.map((d) => d.value))!),
    mine: own == null ? null : place(own),
    mineDecks: mineValues.map(place),
    pod: place(pod.mean),
  };
}

export type SaltTier = 'friendly' | 'mild' | 'salty';

/** Salt Sum tiers: Friendly below 35, Mild to 45, Salty from 45 */
export const SALT_TIERS: readonly { tier: SaltTier; label: string; from: number }[] = [
  { tier: 'friendly', label: 'Friendly', from: -Infinity },
  { tier: 'mild', label: 'Mild', from: 35 },
  { tier: 'salty', label: 'Salty', from: 45 },
];

export function saltTier(sum: number): { tier: SaltTier; label: string } {
  const found = [...SALT_TIERS].reverse().find((t) => sum >= t.from)!;
  return { tier: found.tier, label: found.label };
}

export interface StyleSalt {
  theirs: { tier: SaltTier; label: string };
  mine: { tier: SaltTier; label: string } | null;
  /** The strip's three bands, each from and to a place 0 to 1 */
  bands: { tier: SaltTier; label: string; start: number; end: number }[];
  /** Every list's place on the strip, 0 to 1 */
  pod: number[];
  /** Their decks on the strip, lowest first, every other one above it */
  their: { deckId: string; art: string | null; place: number; above: boolean }[];
  /** The viewer's lists, on someone else's page */
  mineLists: number[];
  saltiest: { name: string; scryfall_id: string | null; decks: number; of: number } | null;
}

/** Salt: their tier, every list on a strip across the three tiers, and their saltiest card. */
export function styleSalt(style: PlayerStyle, mine: PlayerStyle | null): StyleSalt | null {
  const pod = style.pod?.salt;
  const listed = style.decks.flatMap((d) => (d.salt == null ? [] : [{ deckId: d.deck_id, art: d.commander_image_url, salt: d.salt }]));
  const theirSalts = listed.map((d) => d.salt);
  if (!pod || !style.pod || theirSalts.length === 0) return null;
  const viewer = viewerOf(style, mine);
  const mineSalts = viewer ? viewer.decks.flatMap((d) => (d.salt == null ? [] : [d.salt])) : [];
  const own = average(mineSalts);
  // The strip reaches past both tier lines and every list in the pod
  const low = Math.min(pod.min, SALT_TIERS[1].from - 10);
  const high = Math.max(pod.max, SALT_TIERS[2].from + 10);
  const pad = (high - low) * 0.04;
  const place = (value: number) => styleBetween(value, low - pad, high + pad);
  const lines = [0, place(SALT_TIERS[1].from), place(SALT_TIERS[2].from), 1];
  return {
    theirs: saltTier(average(theirSalts)!),
    mine: own == null ? null : saltTier(own),
    bands: SALT_TIERS.map((t, i) => ({ tier: t.tier, label: t.label, start: lines[i], end: lines[i + 1] })),
    pod: style.pod.salts.map(place),
    their: listed
      .sort((a, b) => a.salt - b.salt)
      .map((d, i) => ({ deckId: d.deckId, art: d.art, place: place(d.salt), above: i % 2 === 0 })),
    mineLists: mineSalts.map(place),
    saltiest: style.saltiest ? { name: style.saltiest.name, scryfall_id: style.saltiest.scryfall_id, decks: style.saltiest.decks, of: style.decks.length } : null,
  };
}

/** Where a value sits between two ends, 0 to 1. */
export function styleBetween(value: number, low: number, high: number): number {
  return high > low ? Math.min(1, Math.max(0, (value - low) / (high - low))) : 0.5;
}
