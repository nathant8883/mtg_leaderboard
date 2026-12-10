/**
 * Deck power: the Power tab on a deck and the pod's Power rankings.
 */
import { easeOutCubic } from '../motion/easing';
import type { DeckBracket } from '../types/decklist';
import type {
  DeckPower,
  PowerDot,
  PowerHistory,
  PowerOpponent,
  PowerPerformance,
  PowerPreconMark,
  PowerRankedDeck,
  PowerSalt,
  PowerSaltItem,
} from '../types/power';
import { ordinal, rarityForPlace, type Rarity } from '../utils/rarity';
import { monthDay, parseDay } from './games';
import { BRACKET_NAMES, bracketName } from './stats';

// ---------------------------------------------------------------------------------------------
// Tabs
// ---------------------------------------------------------------------------------------------

export const DECK_TABS = ['list', 'stats', 'power', 'history'] as const;
export type DeckTab = (typeof DECK_TABS)[number];

/** A list the viewer can open: every tab. A hidden list: Stats and Power. No list: Power. */
export function deckTabs(listed: boolean, hidden: boolean): DeckTab[] {
  if (listed) return [...DECK_TABS];
  if (hidden) return ['stats', 'power'];
  return ['power'];
}

// ---------------------------------------------------------------------------------------------
// Numbers
// ---------------------------------------------------------------------------------------------

/** "18% by turn 6": the chance a combo is online by turn 6; "–" with no combos or no odds. */
export function comboOddsText(odds: number | null | undefined, combos: number): string {
  if (combos <= 0 || odds == null || !Number.isFinite(odds)) return '–';
  return `${Math.round(odds * 100)}% by turn 6`;
}

/** One decimal, or "–" when there is none. */
export function powerText(value: number | null | undefined): string {
  return value == null || !Number.isFinite(value) ? '–' : value.toFixed(1);
}

/** vs meta as signed whole percentage points: "+8%", "−3%", "0%"; "–" with no games. */
export function metaText(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '–';
  const points = Math.round(value * 100);
  return points > 0 ? `+${points}%` : points < 0 ? `−${Math.abs(points)}%` : '0%';
}

const PERFORMANCE_WORDS: Record<PowerPerformance, string> = {
  over: 'Overperforming',
  under: 'Underperforming',
  even: 'On par',
};

/** How the deck does against the meta, in a word; null with no games. */
export function performanceText(performance: PowerPerformance | null | undefined): string | null {
  return performance ? PERFORMANCE_WORDS[performance] : null;
}

/** One figure of a row: its value, a smaller part after it, and its word. */
export interface PowerFigure {
  key: string;
  label: string;
  value: string;
  /** Smaller, after the value on its line: the record's win rate, "(35%)". */
  after?: string;
}

/** "6–11" with its win rate "35%"; no rate before a game. */
export function recordFigure(wins: number, losses: number): PowerFigure & { key: 'record' } {
  const games = wins + losses;
  return games > 0
    ? { key: 'record', label: 'Record', value: `${wins}–${losses}`, after: `${Math.round((wins / games) * 100)}%` }
    : { key: 'record', label: 'Record', value: `${wins}–${losses}` };
}

/** The figures under Against the Meta: Record with its rate, Expected wins, Edge. */
export function powerFigures(power: DeckPower): PowerFigure[] {
  return [
    recordFigure(power.wins, Math.max(0, power.games - power.wins)),
    { key: 'expected', label: 'Expected wins', value: powerText(power.expected_wins) },
    { key: 'meta', label: 'Edge', value: metaText(power.vs_meta) },
  ];
}

/** How full a 1 to 10 meter is, in percent. */
export function powerFill(value: number | null | undefined): number {
  if (value == null || !Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, value * 10));
}

/** "3rd", with its rarity for the top three. */
export function powerRank(rank: number | null | undefined): { text: string; rarity: Rarity | null } | null {
  if (rank == null || rank < 1) return null;
  return { text: ordinal(rank), rarity: rank <= 3 ? rarityForPlace(rank) : null };
}

// ---------------------------------------------------------------------------------------------
// The strip: every ranked deck on a line, power 1 to 10 or salt 0 to the pod's saltiest
// ---------------------------------------------------------------------------------------------

export type StripDotKind = 'deck' | 'mine' | 'other';

/** The line's ends and the labels under its start, middle and end. */
export interface StripAxis {
  min: number;
  max: number;
  labels: string[];
}

export const POWER_AXIS: StripAxis = { min: 1, max: 10, labels: ['1', '5', '10'] };

/** A value's place along the line in percent, clamped to its ends. */
export function stripLeft(value: number, axis: StripAxis = POWER_AXIS): number {
  const span = axis.max - axis.min || 1;
  return Math.min(100, Math.max(0, ((value - axis.min) / span) * 100));
}

/** Each dot's place along the line in percent; this deck's dot comes last so it draws on top. */
export function stripDots(
  dots: readonly PowerDot[],
  deckId: string | null,
  viewerId: string | null,
  axis: StripAxis = POWER_AXIS,
): { left: number; kind: StripDotKind }[] {
  const place = (value: number) => stripLeft(value, axis);
  const others = dots
    .filter((dot) => dot.deck_id !== deckId)
    .map((dot) => ({ left: place(dot.power), kind: (viewerId && dot.player_id === viewerId ? 'mine' : 'other') as StripDotKind }));
  const deck = dots.find((dot) => dot.deck_id === deckId);
  return deck ? [...others, { left: place(deck.power), kind: 'deck' }] : others;
}

/** The Salt strip: the pod's Salt Sums from 0 up to the next ten past the saltiest; just this deck
 *  outside a pod; null without a Salt Sum. */
export function saltStrip(salt: PowerSalt, deckId: string): { dots: PowerDot[]; axis: StripAxis } | null {
  if (salt.total == null || !Number.isFinite(salt.total)) return null;
  const dots: PowerDot[] = salt.pod.length > 0
    ? salt.pod.map((dot) => ({ deck_id: dot.deck_id, player_id: dot.player_id, power: dot.salt }))
    : [{ deck_id: deckId, player_id: '', power: salt.total }];
  const top = Math.max(salt.total, ...dots.map((dot) => dot.power));
  const max = Math.max(10, Math.ceil(top / 10) * 10);
  return { dots, axis: { min: 0, max, labels: ['0', String(max / 2), String(max)] } };
}

// ---------------------------------------------------------------------------------------------
// Salt against the pod
// ---------------------------------------------------------------------------------------------

export type SaltVerdict = 'above' | 'below' | 'even';

const SALT_VERDICT_WORDS: Record<SaltVerdict, string> = { above: 'Above the pod', below: 'Below the pod', even: 'On par' };

function saltSpread(salt: PowerSalt): { mean: number; spread: number } | null {
  const sums = salt.pod.map((dot) => dot.salt);
  if (sums.length < 2) return null;
  const mean = sums.reduce((a, b) => a + b, 0) / sums.length;
  const spread = Math.sqrt(sums.reduce((a, b) => a + (b - mean) ** 2, 0) / sums.length);
  return { mean, spread };
}

/** Above or below the pod when the Salt Sum is more than one standard deviation of the pod's lists
 *  from their average, on par inside it; null with no other list to compare with. */
export function saltVerdict(salt: PowerSalt | null | undefined): SaltVerdict | null {
  if (!salt || salt.total == null || !Number.isFinite(salt.total)) return null;
  const pod = saltSpread(salt);
  if (!pod) return null;
  if (pod.spread === 0) return 'even';
  const z = (salt.total - pod.mean) / pod.spread;
  // Two lists sit exactly one spread from their average; rounding must not tip them over
  return z > 1 + 1e-9 ? 'above' : z < -1 - 1e-9 ? 'below' : 'even';
}

export function saltVerdictText(verdict: SaltVerdict | null | undefined): string | null {
  return verdict ? SALT_VERDICT_WORDS[verdict] : null;
}

// ---------------------------------------------------------------------------------------------
// Precons: where recent Commander precons sit on the 1 to 10 scale
// ---------------------------------------------------------------------------------------------

/** Where the precon divider goes among the rankings' rows: before the first deck under the precon
 *  median (the end when none is); -1 with no rows or no precons. */
export function preconDivider(rows: readonly { deck: Pick<PowerRankedDeck, 'power'> }[], mark: PowerPreconMark | null | undefined): number {
  if (!mark || rows.length === 0) return -1;
  const under = rows.findIndex(({ deck }) => deck.power < mark.median);
  return under === -1 ? rows.length : under;
}

// ---------------------------------------------------------------------------------------------
// What a metric means: the drawer a tap on it opens
// ---------------------------------------------------------------------------------------------

export const POWER_EXPLAINER_KEYS = [
  'composite', 'list', 'pilot', 'expected', 'edge', 'verdict', 'salt', 'salt_verdict', 'combos', 'synergy', 'mana_base',
] as const;
export type PowerExplainerKey = (typeof POWER_EXPLAINER_KEYS)[number];

export interface PowerExplainer {
  title: string;
  paragraphs: string[];
  /** This deck's own numbers, last; null when it has none yet */
  deck: string | null;
}

function percent(part: number, whole: number): number {
  return Math.round((part / whole) * 100);
}

/** The title, the plain words and this deck's numbers for one metric of the Power tab. */
export function powerExplainer(key: PowerExplainerKey, power: DeckPower): PowerExplainer {
  const played = power.games > 0 && power.expected_wins != null;
  switch (key) {
    case 'composite':
      return {
        title: 'Power',
        paragraphs: [
          'It starts at the Deck list score and moves after every game, on a 1 to 10 scale.',
          'The list counts as about 8 games, so it decides most of the number while a deck is new and less as the deck plays more.',
        ],
        deck: power.list == null
          ? 'No list is linked, so this equals the Pilot Score.'
          : power.games === 0
            ? 'No games yet, so this is the Deck list score.'
            : `This deck has a ${powerText(power.list)} list and a ${powerText(power.results)} Pilot Score over ${power.games} games.`,
      };
    case 'list':
      return {
        title: 'Deck list',
        paragraphs: [
          'It scores the list from 1 to 10 on paper, before any games.',
          'It goes up with Game Changers, combos it can put together by turn 6, fast mana, tutors, interaction, card draw, ramp that costs 2 or less, a low average mana value, synergy with the commander and a mana base that can cast the spells. Construction shows each of them.',
          'The dotted tick under the band is the median of every Commander precon released since 2023, scored the same way.',
        ],
        deck: power.list != null && power.precons?.beats != null
          ? `This list scores higher than ${power.precons.beats}% of those precons.`
          : null,
      };
    case 'pilot':
      return {
        title: 'Pilot Score',
        paragraphs: [
          'It rates the deck\'s games from 1 to 10 and leaves the list out, so it shows how the deck has been played. It works like Elo, adjusted for multiplayer games.',
          'Beating strong decks raises it more than beating weak ones. Winning at a five-player table also counts for more than winning at a three-player one, because the odds were longer. The first few games move it the most.',
        ],
        deck: null,
      };
    case 'expected':
      return {
        title: 'Expected wins',
        paragraphs: ['How many games an average deck would have won if it had played this deck\'s games, against the same opponents.'],
        deck: played ? `This deck won ${power.wins} of ${power.games}. An average deck would have won about ${powerText(power.expected_wins)}.` : null,
      };
    case 'edge':
      return {
        title: 'Edge',
        paragraphs: [
          'It compares this deck\'s win rate with what an average deck would have managed in the same games. Above zero means this deck wins more often.',
        ],
        deck: played
          ? `It has won ${percent(power.wins, power.games)}% of its games, where an average deck would have won ${percent(power.expected_wins!, power.games)}%.`
          : null,
      };
    case 'verdict':
      return {
        title: performanceText(power.performance) ?? 'Against the Meta',
        paragraphs: [
          'Overperforming means the deck has won more than an average deck would have, by a margin bigger than luck usually explains. Underperforming is the same margin the other way, and On par is anything closer.',
        ],
        deck: played ? `It has ${power.wins} wins so far, where an average deck would have about ${powerText(power.expected_wins)}.` : null,
      };
    case 'salt': {
      const salt = power.salt;
      const place = salt?.rank == null ? null : salt.rank === 1 ? 'the saltiest' : `${ordinal(salt.rank)} saltiest`;
      return {
        title: 'Salt Sum',
        paragraphs: [
          'It adds up the EDHREC salt score of every card in the deck. EDHREC players vote on how annoying a card is to play against, from 0 to 4, and Archidekt totals decks the same way.',
          'The rank and the dots compare it with the other decks in the pod that have a list.',
        ],
        deck: salt?.total == null
          ? null
          : place
            ? `At ${powerText(salt.total)}, it's ${place} of the ${salt.ranked_of} lists in the pod.`
            : `Its total is ${powerText(salt.total)}.`,
      };
    }
    case 'salt_verdict': {
      const pod = power.salt ? saltSpread(power.salt) : null;
      return {
        title: saltVerdictText(saltVerdict(power.salt)) ?? 'Salt',
        paragraphs: [
          'Above the pod means this deck\'s Salt Sum is over the pod\'s average by more than the usual spread between the pod\'s lists. Below the pod means it falls that far short, and the rest is On par.',
        ],
        deck: pod && power.salt?.total != null
          ? `The pod's lists average ${powerText(pod.mean)}, and this one is at ${powerText(power.salt.total)}.`
          : null,
      };
    }
    case 'combos': {
      const combos = power.components.find((c) => c.key === 'combos');
      const odds = combos?.combo_odds;
      const n = combos?.count ?? 0;
      return {
        title: 'Combos',
        paragraphs: [
          'It goldfishes the deck 10,000 times, playing it alone, and counts how often one of its combos is ready by its sixth turn: every piece in hand or cast, and the mana to cast them and set it off.',
          'Only natural draws and tutors find the pieces. Card draw and the other players are left out, so the real odds are a little higher. The higher they are, the more the combos add to the Deck list score.',
        ],
        deck: n === 0
          ? null
          : odds == null || !Number.isFinite(odds)
            ? null
            : n === 1
              ? `Its combo is ready by turn 6 in ${Math.round(odds * 100)}% of games.`
              : `One of its ${n} combos is ready by turn 6 in ${Math.round(odds * 100)}% of games.`,
      };
    }
    case 'synergy': {
      const precon = power.precons?.counts.synergy;
      return {
        title: 'Synergy',
        paragraphs: [
          'It shows how much the deck plays the cards that suit its commander. EDHREC gives every card a synergy score for each commander: how much more often that commander\'s decks play it than other decks of the same colours.',
          'This is the average over the deck\'s spells, leaving out the highest and lowest tenth. A card EDHREC doesn\'t list for the commander counts as 0. More synergy adds a little to the Deck list score.',
        ],
        deck: power.synergy == null
          ? null
          : precon != null
            ? `This deck's spells average ${metaText(power.synergy)}, against ${metaText(precon)} for the median precon.`
            : `This deck's spells average ${metaText(power.synergy)}.`,
      };
    }
    case 'mana_base': {
      const mana = power.mana_base;
      return {
        title: 'Mana base',
        paragraphs: [
          'It scores from 0 to 10 whether the deck can cast its spells on time, by Frank Karsten\'s numbers for Commander decks.',
          'Four tenths of it is the land count, against the lands Karsten recommends for the deck\'s average mana value and its cheap card draw and ramp. Four tenths is coloured sources: the lands, rocks and dorks that make each colour, against what each spell\'s cost needs. The last fifth is how many lands enter untapped.',
        ],
        deck: mana
          ? `It runs ${Math.round(mana.lands)} lands where Karsten recommends ${Math.round(mana.recommended_lands)}, ${percent(mana.untapped, 1)}% of them enter untapped, and its spells have ${percent(mana.sources, 1)}% of the coloured sources they need.`
          : null,
      };
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Construction
// ---------------------------------------------------------------------------------------------

export const POWER_LIST_TITLES = {
  game_changers: 'Game Changers',
  combos: 'Combos',
  fast_mana: 'Fast mana',
  tutors: 'Tutors',
  interaction: 'Interaction',
  free_interaction: 'Free interaction',
  draw_engines: 'Card draw',
  ramp: 'Ramp',
  curve: 'Avg mana value',
  mana_base: 'Mana base',
  synergy: 'Synergy',
  mass_land_denial: 'Mass land denial',
  extra_turns: 'Extra turns',
} as const;

export type PowerListKey = keyof typeof POWER_LIST_TITLES;

export interface PowerListRow {
  key: PowerListKey;
  title: string;
  /** Greys the row at 0 */
  count: number;
  /** What the row says at the right: the count, combo odds "18% by turn 6", the average mana value "2.6", the mana
   *  base "7.4" or synergy "+12%" */
  value: string;
  /** One of the things the deck's bracket rests on */
  marked: boolean;
  /** Card names, one group per strip of pictures (one per combo). Empty when hidden or none. */
  groups: string[][];
  /** The drawer a tap opens: on the row when it has no pictures, on its value when it has (Combos) */
  explain: PowerExplainerKey | null;
}

const FROM_BRACKET = ['game_changers', 'combos', 'mass_land_denial', 'extra_turns'] as const;

function count(value: number | null | undefined): number {
  return value != null && Number.isFinite(value) && value > 0 ? Math.trunc(value) : 0;
}

/** The thirteen rows of Construction, zero rows included. */
export function powerListRows(power: DeckPower, bracket: DeckBracket | null | undefined): PowerListRow[] {
  const reasons = bracket?.reasons ?? [];
  return (Object.keys(POWER_LIST_TITLES) as PowerListKey[]).map((key) => {
    if (key === 'curve') {
      const average = power.average_mana_value;
      const known = average != null && Number.isFinite(average) && average > 0;
      // One decimal, as the Stats tab's mana curve writes it
      return { key, title: POWER_LIST_TITLES[key], count: known ? average : 0, value: known ? average.toFixed(1) : '–', marked: false, groups: [], explain: null };
    }
    if (key === 'mana_base') {
      const score = power.mana_base?.score;
      const known = score != null && Number.isFinite(score);
      // On the 0 to 10 scale of the scores above it
      return { key, title: POWER_LIST_TITLES[key], count: known ? score : 0, value: powerText(score), marked: false, groups: [], explain: 'mana_base' };
    }
    if (key === 'synergy') {
      const synergy = power.synergy;
      const known = synergy != null && Number.isFinite(synergy);
      // A signed percentage, as EDHREC writes synergy; greyed at 0% and when absent
      return {
        key, title: POWER_LIST_TITLES[key], count: known ? Math.abs(Math.round(synergy * 100)) : 0, value: metaText(synergy),
        marked: false, groups: [], explain: 'synergy',
      };
    }
    let groups: string[][];
    let n: number;
    if ((FROM_BRACKET as readonly string[]).includes(key)) {
      const bracketKey = key as (typeof FROM_BRACKET)[number];
      if (bracketKey === 'combos') {
        groups = (bracket?.combos ?? []).map((combo) => [...combo.cards]).filter((cards) => cards.length > 0);
        n = count(bracket?.counts?.combos) || groups.length;
        const odds = power.components.find((c) => c.key === 'combos')?.combo_odds;
        const marked = reasons.includes('two_card_combos');
        // The odds of one being online by turn 6 in place of the count; the strips still open
        return { key, title: POWER_LIST_TITLES[key], count: n, value: comboOddsText(odds, n), marked, groups, explain: 'combos' };
      } else {
        const names = bracket?.[bracketKey] ?? [];
        groups = names.length > 0 ? [[...names]] : [];
        n = count(bracket?.counts?.[bracketKey]) || names.length;
      }
    } else {
      const component = power.components.find((c) => c.key === key);
      groups = component && component.cards.length > 0 ? [[...component.cards]] : [];
      n = count(component?.count);
    }
    const marked = reasons.includes(key);
    return { key, title: POWER_LIST_TITLES[key], count: n, value: String(n), marked, groups, explain: null };
  });
}

// ---------------------------------------------------------------------------------------------
// Salt and Against
// ---------------------------------------------------------------------------------------------

/** "A + B" for a combo, the card's name for a card. */
export function saltTitle(item: PowerSaltItem): string {
  return item.cards.join(' + ');
}

/** "4–3": this deck's wins, then theirs. */
export function opponentRecord(opponent: PowerOpponent): string {
  return `${opponent.wins}–${opponent.their_wins}`;
}

// ---------------------------------------------------------------------------------------------
// Rankings
// ---------------------------------------------------------------------------------------------

export type PowerFilter = 'all' | 'mine';

/** All decks and Mine; the season is a chip of its own. */
export function powerFilters(): { value: PowerFilter; label: string }[] {
  return [
    { value: 'all', label: 'All decks' },
    { value: 'mine', label: 'Mine' },
  ];
}

/** The decks a chip keeps, each with its place in the whole pod. */
export function filterRankings(
  decks: readonly PowerRankedDeck[],
  filter: PowerFilter,
  viewerId: string | null,
): { deck: PowerRankedDeck; rank: number }[] {
  const ranked = decks.map((deck, i) => ({ deck, rank: i + 1 }));
  if (filter === 'all') return ranked;
  return viewerId ? ranked.filter(({ deck }) => deck.player_id === viewerId) : [];
}

// ---------------------------------------------------------------------------------------------
// The bracket band: 1 to 10 cut into the five brackets, each with an even share
// ---------------------------------------------------------------------------------------------

export interface PowerBand {
  bracket: 1 | 2 | 3 | 4 | 5;
  /** Where its share of 1 to 10 starts and ends */
  from: number;
  to: number;
}

/** The shown power scale's bands (backend/app/services/power/scale.py), lowest first. */
export const POWER_BANDS: readonly PowerBand[] = [
  { bracket: 1, from: 1, to: 3 },
  { bracket: 2, from: 3, to: 5 },
  { bracket: 3, from: 5, to: 7 },
  { bracket: 4, from: 7, to: 9 },
  { bracket: 5, from: 9, to: 10 },
];

/** A power's place along the band in percent, clamped to its ends. */
export function powerLeft(value: number): number {
  return Math.min(100, Math.max(0, ((value - 1) / 9) * 100));
}

/** The bracket a power plays in: the band it sits in, a boundary counting as the band above it (7.0 plays
 *  like a 4, 10 like a 5). */
export function powerBand(power: number): PowerBand['bracket'] {
  return (POWER_BANDS.find((band) => power < band.to) ?? POWER_BANDS[POWER_BANDS.length - 1]).bracket;
}

/** "Power 7–9": a band's share of the scale. */
export function powerBandRange(bracket: number): string {
  const band = POWER_BANDS.find((b) => b.bracket === bracket);
  return band ? `Power ${band.from}–${band.to}` : '';
}

/** `lit`: the rules bracket. `below` and `above` it are drawn apart. */
export type BandState = 'lit' | 'below' | 'above';

export interface BandSegment {
  bracket: number;
  /** Its share of the track's width: 2, or 1 for cEDH */
  share: number;
  /** Its ends along the track in percent */
  left: number;
  right: number;
  state: BandState;
  /** Where its number sits: the middle, or away from the needle when the needle is inside it */
  numberAt: 'center' | 'start' | 'end';
}

/** The five segments of the track. `lit` is the rules bracket (null: none lit, every segment `above`);
 *  `needle` the power, whose segment moves its number clear of it. */
export function bandSegments(lit: number | null | undefined, needle?: number | null): BandSegment[] {
  return POWER_BANDS.map(({ bracket, from, to }) => {
    const state: BandState = lit == null ? 'above' : bracket === lit ? 'lit' : bracket < lit ? 'below' : 'above';
    let numberAt: BandSegment['numberAt'] = 'center';
    if (needle != null && Number.isFinite(needle) && powerBand(needle) === bracket) {
      numberAt = (needle - from) / (to - from) > 0.5 ? 'start' : 'end';
    }
    return { bracket, share: to - from, left: powerLeft(from), right: powerLeft(to), state, numberAt };
  });
}

/** A deck above the track. */
export interface BandDot {
  key: string;
  /** Its power, 1 to 10, and its place along the track in percent */
  value: number;
  left: number;
  /** One of the viewer's decks: drawn lighter */
  mine: boolean;
}

/** The pod's decks above the track, lowest first (the order they fade in), this deck left out: the needle
 *  is this deck. */
export function bandDots(dots: readonly PowerDot[], deckId: string | null, viewerId: string | null): BandDot[] {
  return dots
    .filter((dot) => dot.deck_id !== deckId && Number.isFinite(dot.power))
    .map((dot) => ({ key: dot.deck_id, value: dot.power, left: powerLeft(dot.power), mine: viewerId != null && dot.player_id === viewerId }))
    .sort((a, b) => a.value - b.value);
}

/** The line under the band: "Bracket 4 Optimized", and "plays like 3" when the power sits in another band. */
export interface BandLine {
  /** The rules bracket; null with no list */
  bracket: number | null;
  /** "Optimized"; empty with no bracket */
  name: string;
  /** The band the power sits in, when it isn't the rules bracket's */
  playsLike: number | null;
}

export function bandLine(power: number | null | undefined, rules: number | null | undefined): BandLine {
  const bracket = rules != null && isBracket(rules) ? rules : null;
  const plays = power != null && Number.isFinite(power) ? powerBand(power) : null;
  return { bracket, name: bracketName(bracket), playsLike: bracket != null && plays != null && plays !== bracket ? plays : null };
}

function isBracket(bracket: number): boolean {
  return POWER_BANDS.some((band) => band.bracket === bracket);
}

// ---------------------------------------------------------------------------------------------
// The pod map: every deck's art piled on the band where its power sits
// ---------------------------------------------------------------------------------------------

/** One pin of the pile, in pixels from the map's left edge and its foot. */
export interface PileSpot {
  deck_id: string;
  /** The pin's left edge */
  left: number;
  /** How many pins it sits on: 0 is on the band */
  level: number;
  /** Its place from the weakest deck up, which is also the order the pile drops in */
  order: number;
  /** How far its foot stands above the band */
  bottom: number;
  /** When it starts to fall, in ms from the page opening */
  delay: number;
}

export interface PileLayout {
  spots: PileSpot[];
  /** The pile's height: its tallest stack, never more than PILE_HEIGHT */
  height: number;
  /** How far each level stands above the last: PILE_STEP, or less once a stack is taller than PILE_LEVELS */
  step: number;
}

/** The pin's size and how far each level stands above the last. */
export const PILE_PIN = 24;
export const PILE_STEP = 26;
/** The map is never taller than this many pins standing on each other; a taller stack overlaps like coins. */
export const PILE_LEVELS = 5;
export const PILE_HEIGHT = (PILE_LEVELS - 1) * PILE_STEP + PILE_PIN;
/** The drop takes no longer than it does for the 24 decks it was drawn for. */
const PILE_DROP_DECKS = 24;

/** Every deck at its power along a map `width` wide, weakest first; a pin that would touch one already
 *  on its level goes up a level. Pins keep inside the map at its ends. A stack taller than PILE_LEVELS
 *  closes up so the map stays PILE_HEIGHT, and a big pod's drop runs as fast as needed to take as long as 24 decks'. */
export function powerPile(
  decks: readonly Pick<PowerRankedDeck, 'deck_id' | 'deck_name' | 'power'>[],
  width: number,
  pin: number = PILE_PIN,
  step: number = PILE_STEP,
): PileLayout {
  const order = [...decks].sort(
    (a, b) => a.power - b.power || a.deck_name.localeCompare(b.deck_name) || a.deck_id.localeCompare(b.deck_id),
  );
  const placed: { x: number; level: number }[] = [];
  const spots = order.map((deck, i) => {
    const x = Math.min(Math.max((powerLeft(deck.power) / 100) * width, pin / 2), Math.max(pin / 2, width - pin / 2));
    let level = 0;
    while (placed.some((p) => p.level === level && Math.abs(x - p.x) < pin + 1)) level += 1;
    placed.push({ x, level });
    return { deck_id: deck.deck_id, left: x - pin / 2, level, order: i };
  });
  const top = spots.reduce((most, spot) => Math.max(most, spot.level), 0);
  const rise = top < PILE_LEVELS ? step : ((PILE_LEVELS - 1) * step) / top;
  const pace = order.length > PILE_DROP_DECKS ? (PILE_DROP_DECKS - 1) / (order.length - 1) : 1;
  return {
    spots: spots.map((spot) => ({
      ...spot,
      bottom: spot.level * rise,
      delay: PILE_DROP.start + spot.order * PILE_DROP.perDeck * pace + spot.level * PILE_DROP.perLevel * (rise / step),
    })),
    height: spots.length > 0 ? top * rise + pin : 0,
    step: rise,
  };
}

/** The pile drops in when the page opens: each pin falls 70 from above with a slight overshoot, weakest
 *  first and the higher levels after, then the groups under it rise in one by one (ms). */
export const PILE_DROP = { start: 150, perDeck: 55, perLevel: 40, run: 420, fall: 70 } as const;
export const RANK_REVEAL = { start: 1700, each: 90, run: 380, rise: 14 } as const;

/** The fall: past its place by 6% at 70% of the way, then settled. */
export function pileBounce(x: number): number {
  const t = Math.min(1, Math.max(0, x));
  return t < 0.7 ? easeOutCubic(t / 0.7) * 1.06 : 1.06 - 0.06 * easeOutCubic((t - 0.7) / 0.3);
}

/** When a pin starts to fall, in ms from the page opening. */
export function pileDropDelay(spot: Pick<PileSpot, 'order' | 'level'> & { delay?: number }): number {
  if (spot.delay != null) return spot.delay;
  return PILE_DROP.start + spot.order * PILE_DROP.perDeck + spot.level * PILE_DROP.perLevel;
}

/** A pin at `t` ms: its opacity and how far above its place it is (negative is up). */
export function pileDropFrame(t: number, spot: Pick<PileSpot, 'order' | 'level'>): { opacity: number; y: number } {
  const q = (t - pileDropDelay(spot)) / PILE_DROP.run;
  return { opacity: q <= 0 ? 0 : Math.min(1, q * 3), y: (1 - pileBounce(q)) * -PILE_DROP.fall };
}

/** When the `index`th header or group under the map starts to rise in, in ms from the page opening. */
export function rankRevealDelay(index: number): number {
  return RANK_REVEAL.start + index * RANK_REVEAL.each;
}

/** The `index`th header or group at `t` ms: its opacity and how far below its place it is. */
export function rankRevealFrame(t: number, index: number): { opacity: number; y: number } {
  const q = easeOutCubic((t - rankRevealDelay(index)) / RANK_REVEAL.run);
  return { opacity: q, y: (1 - q) * RANK_REVEAL.rise };
}

/** A narrow phone's map: the pile is laid out no wider than this to time the opening, so it is over by then. */
const NARROW_MAP = 320;

/** How long the page's opening runs, in ms: the last pin settled and the last of `reveals` headers and groups risen. */
export function powerOpeningMs(decks: readonly Pick<PowerRankedDeck, 'deck_id' | 'deck_name' | 'power'>[], reveals: number): number {
  const pile = powerPile(decks, NARROW_MAP).spots.reduce((end, spot) => Math.max(end, pileDropDelay(spot) + PILE_DROP.run), 0);
  return Math.max(pile, rankRevealDelay(reveals) + RANK_REVEAL.run);
}

// ---------------------------------------------------------------------------------------------
// The list, grouped by the band each deck plays in
// ---------------------------------------------------------------------------------------------

/** A move since the last game night: which way and by how much, "0.2". */
export interface PowerMove {
  up: boolean;
  text: string;
}

/** Null when it held. */
export function powerMove(move: number | null | undefined): PowerMove | null {
  if (move == null || !Number.isFinite(move)) return null;
  const text = Math.abs(move).toFixed(1);
  if (text === '0.0') return null;
  return { up: move > 0, text };
}

export interface RankRow {
  deck: PowerRankedDeck;
  /** Its place in the whole pod */
  rank: number;
  mine: boolean;
  /** "Bracket 4 list": the rules bracket of its list, only when the deck plays in a different band */
  listTag: string | null;
  move: PowerMove | null;
}

export interface RankGroup {
  bracket: PowerBand['bracket'];
  /** "Bracket 4" */
  title: string;
  /** "Optimized" */
  name: string;
  /** "Power 7–9" */
  range: string;
  rows: RankRow[];
  /** The precon line goes before this row (the end when it is `rows.length`); -1 for none in this group */
  precon: number;
}

/** "Bracket 4 list" when the list's rules bracket is not the band the deck plays in; null otherwise. */
export function listBracketTag(deck: Pick<PowerRankedDeck, 'bracket' | 'power'>): string | null {
  return deck.bracket != null && deck.bracket !== powerBand(deck.power) ? `Bracket ${deck.bracket} list` : null;
}

/** The decks a chip keeps, cut into the bands they play in, strongest band first; empty bands are left out.
 *  The precon line sits where today's divider does: before the first deck under the median. */
export function rankGroups(
  decks: readonly PowerRankedDeck[],
  filter: PowerFilter,
  viewerId: string | null,
  mark: PowerPreconMark | null | undefined,
): RankGroup[] {
  const rows = filterRankings(decks, filter, viewerId);
  const divider = preconDivider(rows, mark);
  const groups: RankGroup[] = [];
  rows.forEach(({ deck, rank }, index) => {
    const bracket = powerBand(deck.power);
    let group = groups[groups.length - 1];
    if (!group || group.bracket !== bracket) {
      group = { bracket, title: `Bracket ${bracket}`, name: BRACKET_NAMES[bracket], range: powerBandRange(bracket), rows: [], precon: -1 };
      groups.push(group);
    }
    if (index === divider) group.precon = group.rows.length;
    group.rows.push({
      deck,
      rank,
      mine: viewerId != null && deck.player_id === viewerId,
      listTag: listBracketTag(deck),
      move: powerMove(deck.move),
    });
  });
  if (divider === rows.length && groups.length > 0) groups[groups.length - 1].precon = groups[groups.length - 1].rows.length;
  return groups;
}

// ---------------------------------------------------------------------------------------------
// The landing: the score runs the band and lands in its bracket when the tab opens
// ---------------------------------------------------------------------------------------------

/** Its moments in ms from the tab opening (Milo's power-land). */
export const POWER_LAND = {
  /** The pod's dots fade in one by one */
  dotFrom: 100,
  dotStagger: 25,
  dotMs: 300,
  /** The needle runs from 1 to the score while the number counts up with it */
  needleFrom: 300,
  needleMs: 1500,
  /** The segments take their final state and the lit one pulses */
  settle: 1800,
  pulseMs: 300,
  pulseScale: 0.25,
  /** The rank fades in and rises */
  rankFrom: 1800,
  rankMs: 400,
  rankRise: 10,
  /** The line under the band fades in */
  lineFrom: 1900,
  lineMs: 400,
  /** Made of: pins, labels, span and share bar, one after another */
  madeFrom: 2200,
  madeStagger: 70,
  madeMs: 350,
} as const;

/** 0 to 1 over `ms` from `from`, eased out. */
export function landFade(t: number, from: number, ms: number): number {
  return easeOutCubic((t - from) / ms);
}

export interface PowerLandFrame {
  /** How far the needle has run, 0 to 1 */
  run: number;
  needleShown: boolean;
  /** The number as it counts up */
  value: number;
  /** The segments are in their final state */
  settled: boolean;
  /** The lit segment's height, 1 at rest */
  pulse: number;
  rank: number;
  rankRise: number;
  line: number;
}

/** The landing at `t` ms for a score of `value`. */
export function powerLandFrame(t: number, value: number): PowerLandFrame {
  const L = POWER_LAND;
  const run = landFade(t, L.needleFrom, L.needleMs);
  const settled = t >= L.settle;
  const inPulse = t >= L.settle && t < L.settle + L.pulseMs;
  const rank = landFade(t, L.rankFrom, L.rankMs);
  return {
    run,
    needleShown: t >= L.needleFrom,
    value: 1 + (value - 1) * run,
    settled,
    pulse: inPulse ? 1 + L.pulseScale * Math.sin(((t - L.settle) / L.pulseMs) * Math.PI) : 1,
    rank,
    rankRise: (1 - rank) * L.rankRise,
    line: landFade(t, L.lineFrom, L.lineMs),
  };
}

/** The `i`th pod dot's opacity. */
export function powerLandDot(t: number, i: number): number {
  return landFade(t, POWER_LAND.dotFrom + i * POWER_LAND.dotStagger, POWER_LAND.dotMs);
}

/** The `i`th piece of Made of's opacity. */
export function powerLandMade(t: number, i: number): number {
  return landFade(t, POWER_LAND.madeFrom + i * POWER_LAND.madeStagger, POWER_LAND.madeMs);
}

/** When everything has landed, for `dots` pod dots and `made` pieces of Made of. */
export function powerLandEnd(dots: number, made: number): number {
  const L = POWER_LAND;
  return Math.max(
    L.settle + L.pulseMs,
    L.rankFrom + L.rankMs,
    L.lineFrom + L.lineMs,
    dots > 0 ? L.dotFrom + (dots - 1) * L.dotStagger + L.dotMs : 0,
    made > 0 ? L.madeFrom + (made - 1) * L.madeStagger + L.madeMs : 0,
  );
}

/** The segment the running needle is over while it runs (tinted), or null. */
export function landPassing(frame: PowerLandFrame, target: number): number | null {
  if (!frame.needleShown || frame.settled) return null;
  const x = powerLeft(target) * frame.run;
  const band = POWER_BANDS.find((b) => x >= powerLeft(b.from) && x < powerLeft(b.to)) ?? POWER_BANDS[POWER_BANDS.length - 1];
  return band.bracket;
}

// ---------------------------------------------------------------------------------------------
// Made of: the list and the pilot on one line, and how much each counts
// ---------------------------------------------------------------------------------------------

/** What the list's head start is worth, in games (backend ratings.py: PRIOR_SIGMA). */
export const LIST_WORTH_GAMES = 8;

export interface MadeOfPin {
  key: 'list' | 'pilot';
  label: string;
  value: number | null;
  /** Along the line in percent; null with no value (its label then sits at the line's end) */
  left: number | null;
  /** How its label hangs from its pin: centred over it, or ending (`end`) or starting (`start`) at it */
  anchor: 'center' | 'start' | 'end';
  /** With no value: the end of the line its dash sits at */
  side: 'left' | 'right';
}

export interface MadeOfShare {
  key: 'list' | 'games';
  label: string;
  /** Whole percent */
  percent: number;
}

export interface MadeOf {
  /** The power's pin */
  left: number;
  /** List first, then pilot, whichever is lower drawn on the left */
  pins: MadeOfPin[];
  /** The stretch between the two pins, in percent; null with only one */
  span: { left: number; width: number } | null;
  shares: MadeOfShare[];
}

const LABEL_ROOM = 14; // percent of the line two centred labels need between their pins
const EDGE_ROOM = 7; // percent of the line a centred label needs from an end

/** The list and the pilot as pins on the 1 to 10 line with the power between them, and each one's share:
 *  the list is worth LIST_WORTH_GAMES games. */
export function madeOf(power: DeckPower): MadeOf | null {
  if (power.power == null || !Number.isFinite(power.power)) return null;
  const list = power.list != null && Number.isFinite(power.list) ? power.list : null;
  const pilot = power.games > 0 && power.results != null && Number.isFinite(power.results) ? power.results : null;
  const listLeft = list != null ? powerLeft(list) : null;
  const pilotLeft = pilot != null ? powerLeft(pilot) : null;
  // The lower one's label goes on the left; a missing one's dash goes to the far end
  const listFirst = pilotLeft == null || (listLeft != null && listLeft <= pilotLeft);
  const close = listLeft != null && pilotLeft != null && Math.abs(listLeft - pilotLeft) < LABEL_ROOM;
  const anchor = (left: number | null, first: boolean): MadeOfPin['anchor'] => {
    if (left == null) return first ? 'start' : 'end';
    if (close) return first ? 'end' : 'start';
    if (left < EDGE_ROOM) return 'start';
    if (left > 100 - EDGE_ROOM) return 'end';
    return 'center';
  };
  const pins: MadeOfPin[] = [
    { key: 'list', label: 'Deck list', value: list, left: listLeft, anchor: anchor(listLeft, listFirst), side: listFirst ? 'left' : 'right' },
    { key: 'pilot', label: 'Pilot', value: pilot, left: pilotLeft, anchor: anchor(pilotLeft, !listFirst), side: listFirst ? 'right' : 'left' },
  ];
  const span = listLeft != null && pilotLeft != null
    ? { left: Math.min(listLeft, pilotLeft), width: Math.abs(listLeft - pilotLeft) }
    : null;
  const games = `${power.games} ${power.games === 1 ? 'game' : 'games'}`;
  let shares: MadeOfShare[];
  if (list != null && power.games > 0) {
    const listShare = Math.round((LIST_WORTH_GAMES / (LIST_WORTH_GAMES + power.games)) * 100);
    shares = [
      { key: 'list', label: 'Deck list', percent: listShare },
      { key: 'games', label: games, percent: 100 - listShare },
    ];
  } else if (list != null) {
    shares = [{ key: 'list', label: 'Deck list', percent: 100 }];
  } else {
    shares = [{ key: 'games', label: games, percent: 100 }];
  }
  return { left: powerLeft(power.power), pins, span, shares };
}

/** How many pieces of Made of fade in one after another as the landing ends, in this order: the span, the
 *  labels, the pins (list, pilot, power), the shares. */
export function madeOfPieces(made: MadeOf): number {
  return (made.span ? 1 : 0) + made.pins.length + made.pins.filter((pin) => pin.left != null).length + 1 + made.shares.length;
}

// ---------------------------------------------------------------------------------------------
// Over N games: the power after every game, with the bracket bands behind
// ---------------------------------------------------------------------------------------------

export interface TrendPoint {
  /** Across, 0 (the start) to 1 (the last game) */
  x: number;
  /** Up, 0 (the bottom band's foot) to 1 (the top band's head) */
  y: number;
  power: number;
  /** `start` the list score (or the pod's average) before the first game; `last` the power now */
  kind: 'start' | 'win' | 'loss' | 'last';
}

export interface TrendBand {
  bracket: number;
  /** Its foot and head, 0 to 1 up the chart */
  from: number;
  to: number;
  /** The rules bracket */
  lit: boolean;
}

export interface PowerTrend {
  points: TrendPoint[];
  bands: TrendBand[];
  /** Up to four dates along the foot, first and last game included */
  dates: { x: number; text: string }[];
}

/** The power over the games. The chart spans the brackets the line passes through, two at least. */
export function powerTrend(history: PowerHistory | null | undefined, rules: number | null | undefined): PowerTrend | null {
  if (!history || history.games.length === 0) return null;
  const values = [history.start, ...history.games.map((game) => game.power)];
  let lowest: number = powerBand(Math.min(...values));
  let highest: number = powerBand(Math.max(...values));
  if (lowest === highest) {
    const band = POWER_BANDS[lowest - 1];
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    const upper = mean >= (band.from + band.to) / 2;
    if ((upper && highest < 5) || lowest === 1) highest += 1;
    else lowest -= 1;
  }
  const lo = POWER_BANDS[lowest - 1].from;
  const hi = POWER_BANDS[highest - 1].to;
  const y = (value: number) => Math.min(1, Math.max(0, (value - lo) / (hi - lo)));
  const n = history.games.length;
  const points: TrendPoint[] = [
    { x: 0, y: y(history.start), power: history.start, kind: 'start' },
    ...history.games.map((game, i): TrendPoint => ({
      x: (i + 1) / n,
      y: y(game.power),
      power: game.power,
      kind: i === n - 1 ? 'last' : game.won ? 'win' : 'loss',
    })),
  ];
  const bands = POWER_BANDS.filter((band) => band.bracket >= lowest && band.bracket <= highest).map((band) => ({
    bracket: band.bracket, from: y(band.from), to: y(band.to), lit: band.bracket === rules,
  }));
  const picks = [...new Set([0, 1, 2, 3].map((k) => Math.round((k * (n - 1)) / 3)))];
  const dates = picks.map((i) => {
    const day = parseDay(history.games[i].date);
    return { x: (i + 1) / n, text: day ? monthDay(day) : '' };
  });
  return { points, bands, dates };
}

// ---------------------------------------------------------------------------------------------
// Bracket: the counts the bracket rules look at
// ---------------------------------------------------------------------------------------------

export const POWER_RULE_KEYS = ['game_changers', 'combos', 'tutors', 'mass_land_denial', 'extra_turns'] as const;
export type PowerRuleKey = (typeof POWER_RULE_KEYS)[number];

export interface PowerRuleRow {
  key: PowerRuleKey;
  title: string;
  count: number;
  /** Combos: "31% by turn 6"; null on the others and without odds */
  odds: string | null;
  /** Sets the bracket: the red gem */
  marked: boolean;
  /** Card names, one group per strip of pictures (one per combo). Empty when hidden or none. */
  groups: string[][];
  /** The drawer a tap on its count opens (Combos) */
  explain: PowerExplainerKey | null;
}

/** The five lines of Bracket, from the rules bracket's own counts; empty without a bracket. */
export function powerRuleRows(power: DeckPower, bracket: DeckBracket | null | undefined): PowerRuleRow[] {
  if (!bracket) return [];
  const reasons = bracket.reasons ?? [];
  return POWER_RULE_KEYS.map((key) => {
    let groups: string[][];
    if (key === 'combos') {
      groups = (bracket.combos ?? []).map((combo) => [...combo.cards]).filter((cards) => cards.length > 0);
    } else {
      const names = bracket[key] ?? [];
      groups = names.length > 0 ? [[...names]] : [];
    }
    const listed = key === 'combos' ? groups.length : (groups[0]?.length ?? 0);
    const n = count(bracket.counts?.[key]) || listed;
    const marked = reasons.includes(key) || (key === 'combos' && reasons.includes('two_card_combos'));
    if (key === 'combos') {
      const odds = power.components.find((c) => c.key === 'combos')?.combo_odds;
      const text = comboOddsText(odds, n);
      return { key, title: POWER_LIST_TITLES[key], count: n, odds: text === '–' ? null : text, marked, groups, explain: 'combos' };
    }
    return { key, title: POWER_LIST_TITLES[key], count: n, odds: null, marked, groups, explain: null };
  });
}

// ---------------------------------------------------------------------------------------------
// Construction: the rest of the list as a grid of figures
// ---------------------------------------------------------------------------------------------

export const POWER_TILE_KEYS = ['ramp', 'draw_engines', 'interaction', 'free_interaction', 'fast_mana', 'curve', 'mana_base', 'synergy'] as const;
export type PowerTileKey = (typeof POWER_TILE_KEYS)[number];

export interface PowerTile {
  key: PowerTileKey;
  title: string;
  value: string;
  /** Greyed */
  zero: boolean;
  /** Card names to open; empty when hidden or none */
  cards: string[];
  explain: PowerExplainerKey | null;
  /** The mana base's 10-step meter: how many steps are filled; null on the others */
  meter: number | null;
}

/** The eight figures of Construction. */
export function powerTiles(power: DeckPower): PowerTile[] {
  const rows = powerListRows(power, null);
  return POWER_TILE_KEYS.map((key) => {
    const row = rows.find((r) => r.key === key)!;
    const score = power.mana_base?.score;
    return {
      key,
      title: row.title,
      value: row.value,
      zero: row.count === 0,
      cards: row.groups[0] ?? [],
      explain: row.explain,
      meter: key === 'mana_base' && score != null && Number.isFinite(score) ? Math.min(10, Math.max(0, Math.round(score))) : null,
    };
  });
}

// ---------------------------------------------------------------------------------------------
// Salt as cards, and Against as pips
// ---------------------------------------------------------------------------------------------

/** The salt strip without its labels: each list's Salt Sum in percent along the line, this deck's flagged and last. */
export function saltDots(salt: PowerSalt, deckId: string): { key: string; left: number; me: boolean }[] {
  const line = saltStrip(salt, deckId);
  if (!line) return [];
  const others = line.dots.filter((dot) => dot.deck_id !== deckId);
  const me = line.dots.find((dot) => dot.deck_id === deckId) ?? { deck_id: deckId, player_id: '', power: salt.total ?? 0 };
  return [
    ...others.map((dot) => ({ key: dot.deck_id, left: stripLeft(dot.power, line.axis), me: false })),
    { key: deckId, left: stripLeft(me.power, line.axis), me: true },
  ];
}

/** "Above the pod" in the loss colour, "Below the pod" in the gain colour, "On par" plain. */
export function saltVerdictTone(verdict: SaltVerdict | null | undefined): PowerPerformance | null {
  return verdict === 'above' ? 'under' : verdict === 'below' ? 'over' : verdict === 'even' ? 'even' : null;
}

/** A salty card or combo as a card: the picture is its first card's. */
export function saltCard(item: PowerSaltItem): { key: string; card: string; title: string; salt: string } {
  return { key: `${item.kind}-${saltTitle(item)}`, card: item.cards[0] ?? '', title: saltTitle(item), salt: powerText(item.salt) };
}

/** The games against a deck, in order, as pips. */
export function opponentPips(opponent: PowerOpponent): PowerOpponent['results'] {
  return opponent.results ?? [];
}
