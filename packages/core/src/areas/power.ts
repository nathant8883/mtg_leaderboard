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
  PowerRankedDeck,
  PowerSalt,
  PowerSaltItem,
} from '../types/power';
import { ordinal, rarityForPlace, type Rarity } from '../utils/rarity';
import { monthDay, parseDay } from './games';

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

/** A pilot's skill as signed power points, one decimal: "+3.5", "−1.2", "0.0"; null without one. */
export function pilotText(value: number | null | undefined): string | null {
  if (value == null || !Number.isFinite(value)) return null;
  const tenths = Math.round(value * 10);
  const size = (Math.abs(tenths) / 10).toFixed(1);
  return tenths > 0 ? `+${size}` : tenths < 0 ? `−${size}` : '0.0';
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

/** One figure of a row: its value and its word. */
export interface PowerFigure {
  key: string;
  label: string;
  value: string;
}

/** "6–11". */
export function recordFigure(wins: number, losses: number): PowerFigure & { key: 'record' } {
  return { key: 'record', label: 'Record', value: `${wins}–${losses}` };
}

/** The figures under Breakdown: Record, Expected wins and Edge. The owner's skill is in the Games sheet: it shapes the games' move, it isn't added to the sum. */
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
// What a metric means: the drawer a tap on it opens
// ---------------------------------------------------------------------------------------------

export const POWER_EXPLAINER_KEYS = [
  'composite', 'list', 'pod_average', 'games', 'expected', 'edge', 'verdict', 'salt', 'salt_verdict', 'combos', 'synergy', 'mana_base',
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
    case 'composite': {
      const sum = powerBreakdown(power);
      return {
        title: 'Power',
        paragraphs: [
          'It starts at the Deck list score, or the pod\'s average for a deck without a list, and every game moves it from there.',
          'Each game is scored for the player and the deck together, so the deck keeps only what it does beyond its player\'s skill. A good player doesn\'t lift their decks.',
          'The list counts as about 8 games, so it decides most of the number while a deck is new and less as the deck plays more.',
          'Each bracket gets an even share of 1 to 10: Bracket 1 is 1 to 3, Bracket 2 is 3 to 5, Bracket 3 is 5 to 7, Bracket 4 is 7 to 9 and Bracket 5 is 9 to 10.',
        ],
        deck: !sum
          ? null
          : power.games === 0
            ? 'No games yet, so this is the Deck list score.'
            : `It started at ${sum.start}, ${power.list == null ? 'the pod\'s average' : 'its Deck list score'}, and its ${movedText(sum, power.games)}.`,
      };
    }
    case 'list':
      return {
        title: 'Deck list',
        paragraphs: [
          'It scores the list from 1 to 10 on paper, before any games.',
          'Game Changers count the most, then combos it can put together by turn 6 and fast mana. Synergy with the commander, free interaction, ramp that costs 2 or less, a low average mana value, other interaction and tutors add a little. Card draw and the mana base are shown but don\'t change it: lists at every bracket fill them alike.',
          'The weights come from 1,500 public decks whose owners set their bracket.',
          'The dotted tick under the band is the median of every Commander precon released since 2023, scored the same way.',
        ],
        deck: power.list != null && power.precons?.beats != null
          ? `This list scores higher than ${power.precons.beats}% of those precons.`
          : null,
      };
    case 'pod_average': {
      const sum = powerBreakdown(power);
      return {
        title: 'Pod average',
        paragraphs: ['A deck without a list starts at the average Deck list score of the pod\'s decks that have one, and its games move it from there. The average changes as lists are added.'],
        deck: sum ? `In this pod that's ${sum.start}.` : null,
      };
    }
    case 'games': {
      const sum = powerBreakdown(power);
      return {
        title: 'Games',
        paragraphs: [
          'Every game moves the score from where it started: up for a win, down for a loss. Beating strong decks moves it more than beating weak ones, and so does winning at a bigger table.',
          'The first games move it the most. A list counts as about 8 games, so a deck with one moves less at first than a deck without.',
          'Each game is scored for the player and the deck together. A strong player is expected to win more, so their wins move their deck less.',
        ],
        deck: !sum
          ? null
          : power.games === 0
            ? 'No games yet, so nothing has moved it.'
            : [
                sum.tone == null
                  ? `Its ${movedText(sum, power.games)}, at ${sum.start}.`
                  : `Its ${movedText(sum, power.games)}, from ${sum.start} to ${sum.power}.`,
                pilotText(power.pilot) != null ? `Its owner's skill is ${pilotText(power.pilot)}.` : null,
              ]
                .filter(Boolean)
                .join(' '),
      };
    }
    case 'expected':
      return {
        title: 'Expected wins',
        paragraphs: ['How many games an average deck would have won if it had played this deck\'s games, in the same player\'s hands, against the same opponents.'],
        deck: played ? `This deck won ${power.wins} of ${power.games}. An average deck would have won about ${powerText(power.expected_wins)}.` : null,
      };
    case 'edge':
      return {
        title: 'Edge',
        paragraphs: [
          'It compares this deck\'s win rate with what an average deck would have managed in the same games, in the same player\'s hands. Above zero means this deck wins more often.',
        ],
        deck: played
          ? `It has won ${percent(power.wins, power.games)}% of its games, where an average deck would have won ${percent(power.expected_wins!, power.games)}%.`
          : null,
      };
    case 'verdict':
      return {
        title: performanceText(power.performance) ?? 'Against the Meta',
        paragraphs: [
          'Overperforming means the deck has won more than an average deck would have in the same player\'s hands, by a margin bigger than luck usually explains. Underperforming is the same margin the other way, and On par is anything closer.',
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
          'It scores from 0 to 10 whether the deck can cast its spells on time, by Frank Karsten\'s numbers for Commander decks. It doesn\'t change the Deck list score.',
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

/** The decks faced that either deck beat: a deck met only in games a third deck won (0–0) is left out. */
export function againstRows(opponents: readonly PowerOpponent[]): PowerOpponent[] {
  return opponents.filter((opponent) => opponent.wins > 0 || opponent.their_wins > 0);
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

/** `lit`: the bracket lit in the accent. `below` and `above` say which side of it the others are. */
export type BandState = 'lit' | 'below' | 'above';

export interface BandSegment {
  bracket: number;
  /** Its share of the track's width: 2, or 1 for Bracket 5 */
  share: number;
  /** Its ends along the track in percent */
  left: number;
  right: number;
  state: BandState;
}

/** The five segments of the track. `lit` is the bracket lit (null: none lit, every segment `above`). */
export function bandSegments(lit: number | null | undefined): BandSegment[] {
  return POWER_BANDS.map(({ bracket, from, to }) => {
    const state: BandState = lit == null ? 'above' : bracket === lit ? 'lit' : bracket < lit ? 'below' : 'above';
    return { bracket, share: to - from, left: powerLeft(from), right: powerLeft(to), state };
  });
}

// ---------------------------------------------------------------------------------------------
// The dot chart: every deck one small dot, stacked by power over the band
// ---------------------------------------------------------------------------------------------

/** The chart's columns across 1 to 10, a dot's size, how far each level stands above the last and how far the
 *  bottom dot stands above the chart's foot (px; with the band's own 6, the mock's 8 over the band). */
export const DOT_CHART = { columns: 45, dot: 5, step: 7, foot: 2 } as const;

/** One deck in the chart. */
export interface ChartDot {
  deck_id: string;
  /** Its column, 0 at power 1, and how many dots it stands on */
  column: number;
  level: number;
  /** One of the viewer's decks: drawn in the accent */
  mine: boolean;
  /** The bracket it plays in */
  bracket: PowerBand['bracket'];
}

export interface DotChart {
  /** Lowest power first in each column, the viewer's first among equals */
  dots: ChartDot[];
  /** Its tallest column */
  levels: number;
}

/** The bracket a deck is grouped in: the band its power falls in, but never below its list's rules bracket. */
export function rankBracket(deck: Pick<PowerRankedDeck, 'power'> & Partial<Pick<PowerRankedDeck, 'bracket'>>): PowerBand['bracket'] {
  const band = powerBand(deck.power);
  const rules = deck.bracket;
  const floor = rules != null && Number.isInteger(rules) && rules >= 1 && rules <= 5 ? (rules as PowerBand['bracket']) : band;
  return floor > band ? floor : band;
}

/** How a deck's power sits against its list's rules bracket: under it (grouped up to it), over it, or neither (on it,
 *  or no list). */
export type RankLean = 'under' | 'over' | null;

export function rankLean(deck: Pick<PowerRankedDeck, 'power'> & Partial<Pick<PowerRankedDeck, 'bracket'>>): RankLean {
  const rules = deck.bracket;
  if (rules == null || !Number.isInteger(rules) || rules < 1 || rules > 5) return null;
  const band = powerBand(deck.power);
  return band < rules ? 'under' : band > rules ? 'over' : null;
}

/** Every deck as a dot in the column its power falls in, stacked from the band up; a dot's bracket is the one it's
 *  grouped in. */
export function powerDotChart(
  decks: readonly (Pick<PowerRankedDeck, 'deck_id' | 'deck_name' | 'player_id' | 'power'> & Partial<Pick<PowerRankedDeck, 'bracket'>>)[],
  viewerId: string | null,
): DotChart {
  const mine = (deck: Pick<PowerRankedDeck, 'player_id'>) => viewerId != null && deck.player_id === viewerId;
  const order = decks
    .filter((deck) => Number.isFinite(deck.power))
    .sort(
      (a, b) =>
        a.power - b.power ||
        Number(mine(b)) - Number(mine(a)) ||
        a.deck_name.localeCompare(b.deck_name) ||
        a.deck_id.localeCompare(b.deck_id),
    );
  const heights = new Map<number, number>();
  const dots = order.map((deck) => {
    const column = dotColumn(deck.power);
    const level = heights.get(column) ?? 0;
    heights.set(column, level + 1);
    return { deck_id: deck.deck_id, column, level, mine: mine(deck), bracket: rankBracket(deck) };
  });
  return { dots, levels: Math.max(0, ...heights.values()) };
}

/** The column a power falls in. */
export function dotColumn(power: number): number {
  const { columns } = DOT_CHART;
  return Math.min(columns - 1, Math.max(0, Math.floor(((power - 1) / 9) * columns + 1e-9)));
}

/** A dot's left edge in a chart `width` wide (px). */
export function dotLeft(column: number, width: number): number {
  return (column * width) / DOT_CHART.columns + 1;
}

/** A dot's bottom edge above the chart's foot (px). */
export function dotBottom(level: number): number {
  return DOT_CHART.foot + level * DOT_CHART.step;
}

/** The chart's height for its tallest column (px): the top dot sits 2 under its top. */
export function dotChartHeight(levels: number): number {
  return levels * DOT_CHART.step + DOT_CHART.foot;
}

/** What the page is showing: a bracket tapped on the band, Mine, and what search found (null: no search). */
export interface RankView {
  bracket: number | null;
  mine: boolean;
  found: ReadonlySet<string> | null;
  /** Only decks with a list (With lists) */
  lists?: boolean;
}

/** Whether a ranked deck has a list: only a list gives it a bracket. */
export function rankHasList(deck: Pick<PowerRankedDeck, 'bracket'>): boolean {
  return deck.bracket != null;
}

/** The decks the dot chart draws: with With lists on, only those with a list. */
export function chartDecks<T extends Pick<PowerRankedDeck, 'bracket'>>(decks: readonly T[], lists: boolean): readonly T[] {
  return lists ? decks.filter(rankHasList) : decks;
}

/** A dot fades when its deck is not among what the page shows; every deck keeps its dot. */
export function dotFaded(dot: Pick<ChartDot, 'deck_id' | 'mine' | 'bracket'>, view: RankView): boolean {
  return (view.bracket != null && dot.bracket !== view.bracket) || (view.mine && !dot.mine) || (view.found != null && !view.found.has(dot.deck_id));
}

/** How faded a dot is drawn. */
export const DOT_FADED = 0.22;

// ---------------------------------------------------------------------------------------------
// The opening: the dots rise column by column, then the brackets under them
// ---------------------------------------------------------------------------------------------

/** Each dot rises 16 into its place and fades in over 260 ms, left to right and bottom up (Milo's power-rank-drop). */
export const DOT_RISE = { start: 150, perColumn: 22, perLevel: 30, run: 260, rise: 16 } as const;
/** Then each header and bracket under the chart rises 14 into its place, one after another. */
export const RANK_REVEAL = { start: 1700, each: 90, run: 380, rise: 14 } as const;

/** When a dot starts to rise, in ms from the page opening. */
export function dotRiseDelay(dot: Pick<ChartDot, 'column' | 'level'>): number {
  return DOT_RISE.start + dot.column * DOT_RISE.perColumn + dot.level * DOT_RISE.perLevel;
}

/** A dot at `t` ms: how far in it is (its opacity, before any fading) and how far below its place. */
export function dotRiseFrame(t: number, dot: Pick<ChartDot, 'column' | 'level'>): { opacity: number; y: number } {
  const q = easeOutCubic((t - dotRiseDelay(dot)) / DOT_RISE.run);
  return { opacity: q, y: (1 - q) * DOT_RISE.rise };
}

/** When the `index`th header or bracket under the chart starts to rise in, in ms from the page opening. */
export function rankRevealDelay(index: number): number {
  return RANK_REVEAL.start + index * RANK_REVEAL.each;
}

/** The `index`th header or bracket at `t` ms: its opacity and how far below its place it is. */
export function rankRevealFrame(t: number, index: number): { opacity: number; y: number } {
  const q = easeOutCubic((t - rankRevealDelay(index)) / RANK_REVEAL.run);
  return { opacity: q, y: (1 - q) * RANK_REVEAL.rise };
}

/** How long the page's opening runs, in ms: the last dot risen and the last of `reveals` headers and brackets. */
export function powerOpeningMs(chart: DotChart, reveals: number): number {
  const dots = chart.dots.reduce((end, dot) => Math.max(end, dotRiseDelay(dot) + DOT_RISE.run), 0);
  return Math.max(dots, rankRevealDelay(reveals) + RANK_REVEAL.run);
}

// ---------------------------------------------------------------------------------------------
// The brackets: each a ladder of rungs half a point apart, or the ranked rows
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
  move: PowerMove | null;
  /** Its power against its list's rules bracket: under it (and grouped up to it) or over it */
  lean: RankLean;
}

/** One rung of a bracket's ladder: its decks from `at` to half a point above, highest first. */
export interface RankRung {
  at: number;
  /** "6.5" */
  label: string;
  rows: RankRow[];
}

export interface RankGroup {
  bracket: PowerBand['bracket'];
  /** "Bracket 4" */
  title: string;
  /** Highest first */
  rows: RankRow[];
  /** Highest first */
  rungs: RankRung[];
}

/** The rung a power stands on: half points, rounded down (4.9 is on 4.5). */
export function rungOf(power: number): number {
  return Math.floor(power * 2 + 1e-9) / 2;
}

/** Lowercase, without accents, for search. */
function folded(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

/** The decks whose name, commander or player has `query` in it; null with nothing typed. */
export function findDecks(
  decks: readonly Pick<PowerRankedDeck, 'deck_id' | 'deck_name' | 'commander' | 'player_name'>[],
  query: string,
): Set<string> | null {
  const q = folded(query);
  if (!q) return null;
  return new Set(
    decks
      .filter((deck) => [deck.deck_name, deck.commander, deck.player_name].some((text) => folded(text ?? '').includes(q)))
      .map((deck) => deck.deck_id),
  );
}

/** The decks the page shows, cut into brackets, strongest first, each as rungs; empty brackets are left out. A deck's
 *  bracket is its power's band, but never below its list's rules bracket (`rankBracket`), so a group can hold decks
 *  that play under it. Rank runs through the whole pod, as on a deck's own Power tab. */
export function rankGroups(decks: readonly PowerRankedDeck[], view: RankView, viewerId: string | null): RankGroup[] {
  const groups: RankGroup[] = [];
  filterRankings(decks, view.mine ? 'mine' : 'all', viewerId).forEach(({ deck, rank }) => {
    const bracket = rankBracket(deck);
    if (view.bracket != null && bracket !== view.bracket) return;
    if (view.found != null && !view.found.has(deck.deck_id)) return;
    if (view.lists && !rankHasList(deck)) return;
    let group = groups.find((g) => g.bracket === bracket);
    if (!group) {
      group = { bracket, title: `Bracket ${bracket}`, rows: [], rungs: [] };
      groups.push(group);
    }
    const row = {
      deck, rank, mine: viewerId != null && deck.player_id === viewerId, move: powerMove(deck.move), lean: rankLean(deck),
    };
    group.rows.push(row);
    const at = rungOf(deck.power);
    let rung = group.rungs[group.rungs.length - 1];
    if (!rung || rung.at !== at) {
      rung = { at, label: powerText(at), rows: [] };
      group.rungs.push(rung);
    }
    rung.rows.push(row);
  });
  return groups.sort((a, b) => b.bracket - a.bracket);
}

/** In the list, a bracket shows its top five until the page is narrowed to some decks. */
export const RANK_FEW = 5;

/** A bracket's rows in the list: all of them, or its top five and how many it has ("All 27"). */
export function rankListRows(group: RankGroup, view: RankView): { rows: RankRow[]; more: number | null } {
  const all = view.bracket != null || view.mine || view.found != null;
  if (all || group.rows.length <= RANK_FEW) return { rows: group.rows, more: null };
  return { rows: group.rows.slice(0, RANK_FEW), more: group.rows.length };
}

/** The bracket a deck is grouped in, from the rankings; null when it isn't in them. */
export function rankBracketOf(
  decks: readonly (Pick<PowerRankedDeck, 'deck_id' | 'power'> & Partial<Pick<PowerRankedDeck, 'bracket'>>)[],
  deckId: string | null,
): PowerBand['bracket'] | null {
  const deck = deckId ? decks.find((d) => d.deck_id === deckId) : undefined;
  return deck ? rankBracket(deck) : null;
}

// ---------------------------------------------------------------------------------------------
// The ladder's geometry, and a tile's card
// ---------------------------------------------------------------------------------------------

/** px: the rung's label column, a tile and the gap between tiles, the gap between rungs; the card, its height
 *  (art and padding), how far above its tile it stands and how far left of the tile it may start. */
export const LADDER = { label: 34, tile: 40, gap: 5, rungGap: 8, card: 262, cardHeight: 56, cardGap: 10, reach: 110 } as const;

/** Tiles to a line in a ladder `width` wide. */
export function ladderColumns(width: number): number {
  return Math.max(1, Math.floor((width - LADDER.label + LADDER.gap) / (LADDER.tile + LADDER.gap)));
}

/** The `index`th tile of a rung: its left edge in the ladder and the line it is on. */
export function ladderTile(index: number, width: number): { x: number; line: number } {
  const columns = ladderColumns(width);
  return { x: LADDER.label + (index % columns) * (LADDER.tile + LADDER.gap), line: Math.floor(index / columns) };
}

/** A rung's height for `count` tiles. */
export function rungHeight(count: number, width: number): number {
  const lines = Math.max(1, Math.ceil(count / ladderColumns(width)));
  return lines * LADDER.tile + (lines - 1) * LADDER.gap;
}

/** Where a tile's card stands in a ladder `width` wide, the tile's left edge at `x`: its left edge, kept inside
 *  the ladder, and its pointer's middle, from the card's left edge, over the tile. */
export function peekPlace(x: number, width: number): { left: number; pointer: number } {
  const left = Math.max(0, Math.min(Math.max(0, x - LADDER.reach), width - LADDER.card));
  return { left, pointer: x + LADDER.tile / 2 - left };
}

/** "#29": the card's rank. */
export function rankText(rank: number): string {
  return `#${rank}`;
}

// ---------------------------------------------------------------------------------------------
// The landing: the score runs the band and lands in its bracket when the tab opens
// ---------------------------------------------------------------------------------------------

/** Its moments in ms from the tab opening (Milo's power-land). */
export const POWER_LAND = {
  /** The caret runs from 1 to the score while the number counts up with it */
  caretFrom: 300,
  caretMs: 1500,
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
  /** Breakdown: the start, +, the games, =, the power, one after another, each rising */
  sumFrom: 2200,
  sumStagger: 110,
  sumMs: 350,
  sumRise: 8,
} as const;

/** The pieces of Breakdown's sum, in the order they come in: the start, +, the games, =, the power. */
export const BREAKDOWN_PIECES = 5;

/** 0 to 1 over `ms` from `from`, eased out. */
export function landFade(t: number, from: number, ms: number): number {
  return easeOutCubic((t - from) / ms);
}

export interface PowerLandFrame {
  /** How far the caret has run, 0 to 1 */
  run: number;
  caretShown: boolean;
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
  const run = landFade(t, L.caretFrom, L.caretMs);
  const settled = t >= L.settle;
  const inPulse = t >= L.settle && t < L.settle + L.pulseMs;
  const rank = landFade(t, L.rankFrom, L.rankMs);
  return {
    run,
    caretShown: t >= L.caretFrom,
    value: 1 + (value - 1) * run,
    settled,
    pulse: inPulse ? 1 + L.pulseScale * Math.sin(((t - L.settle) / L.pulseMs) * Math.PI) : 1,
    rank,
    rankRise: (1 - rank) * L.rankRise,
    line: landFade(t, L.lineFrom, L.lineMs),
  };
}

/** The `i`th piece of Breakdown's sum: its opacity and how far below its place it is. */
export function powerLandSum(t: number, i: number): { opacity: number; y: number } {
  const q = landFade(t, POWER_LAND.sumFrom + i * POWER_LAND.sumStagger, POWER_LAND.sumMs);
  return { opacity: q, y: (1 - q) * POWER_LAND.sumRise };
}

/** When everything has landed. */
export function powerLandEnd(): number {
  const L = POWER_LAND;
  return Math.max(
    L.settle + L.pulseMs,
    L.rankFrom + L.rankMs,
    L.lineFrom + L.lineMs,
    L.sumFrom + (BREAKDOWN_PIECES - 1) * L.sumStagger + L.sumMs,
  );
}

/** The segment the running caret is over while it runs (tinted), or null. */
export function landPassing(frame: PowerLandFrame, target: number): number | null {
  if (!frame.caretShown || frame.settled) return null;
  const x = powerLeft(target) * frame.run;
  const band = POWER_BANDS.find((b) => x >= powerLeft(b.from) && x < powerLeft(b.to)) ?? POWER_BANDS[POWER_BANDS.length - 1];
  return band.bracket;
}

// ---------------------------------------------------------------------------------------------
// Breakdown: the power as a sum, where it started plus what the games did
// ---------------------------------------------------------------------------------------------

export interface PowerBreakdown {
  /** Where it started: "6.1" */
  start: string;
  /** "Deck list", or "Pod average" for a deck without a list */
  startLabel: 'Deck list' | 'Pod average';
  /** The drawer a tap on the start opens */
  startExplain: 'list' | 'pod_average';
  /** What the games did: "+1.2", "−1.1", "0.0" */
  move: string;
  /** Up or down; null when they left it where it started */
  tone: 'up' | 'down' | null;
  /** "12 games", "1 game", "No games" */
  games: string;
  /** The power: "7.3" */
  power: string;
}

function tenths(value: number): number {
  return Math.round(value * 10);
}

/** The power as "6.1 Deck list + 1.2 from 12 games = 7.3 Power". It is built that way (the start, stretched
 *  onto the shown scale, then each game's move, clamped to 1 and 10), so the move is the shown power less the
 *  shown start and the three always add up. Null without a power. */
export function powerBreakdown(power: DeckPower): PowerBreakdown | null {
  if (power.power == null || !Number.isFinite(power.power)) return null;
  const played = power.games > 0 && power.history != null;
  const start = played ? power.history!.start : (power.list ?? power.power);
  const move = played ? tenths(power.power) - tenths(start) : 0;
  const size = (Math.abs(move) / 10).toFixed(1);
  return {
    start: powerText(start),
    startLabel: power.list == null ? 'Pod average' : 'Deck list',
    startExplain: power.list == null ? 'pod_average' : 'list',
    move: move > 0 ? `+${size}` : move < 0 ? `−${size}` : '0.0',
    tone: move > 0 ? 'up' : move < 0 ? 'down' : null,
    games: power.games > 0 ? `${power.games} ${power.games === 1 ? 'game' : 'games'}` : 'No games',
    power: powerText(power.power),
  };
}

/** "12 games moved it up 1.2", "1 game left it where it started". */
function movedText(sum: PowerBreakdown, games: number): string {
  const count = `${games} ${games === 1 ? 'game' : 'games'}`;
  if (sum.tone == null) return `${count} left it where it started`;
  return `${count} moved it ${sum.tone} ${sum.move.slice(1)}`;
}

// ---------------------------------------------------------------------------------------------
// Over N games: the power after every game, on whole-number lines
// ---------------------------------------------------------------------------------------------

export interface TrendPoint {
  /** Across, 0 (the start) to 1 (the last game) */
  x: number;
  /** Up, 0 (the lowest line) to 1 (the highest) */
  y: number;
  power: number;
  /** `start` where it started before the first game; `last` the power now */
  kind: 'start' | 'win' | 'loss' | 'last';
}

export interface TrendLine {
  /** A whole number of power */
  value: number;
  /** Up, 0 to 1 */
  y: number;
  /** A bracket's edge (3, 5, 7, 9): drawn a shade stronger */
  edge: boolean;
}

export interface PowerTrend {
  points: TrendPoint[];
  /** The whole numbers from just under the lowest point to just over the highest, lowest first */
  lines: TrendLine[];
  /** The start's number goes under its dot (it sits in the top half) rather than over it */
  startBelow: boolean;
  /** Up to four dates along the foot, first and last game included */
  dates: { x: number; text: string }[];
}

const BRACKET_EDGES = POWER_BANDS.slice(0, -1).map((band) => band.to);

/** The power over the games, from where it started. */
export function powerTrend(history: PowerHistory | null | undefined): PowerTrend | null {
  if (!history || history.games.length === 0) return null;
  const values = [history.start, ...history.games.map((game) => game.power)];
  const lo = Math.max(1, Math.floor(Math.min(...values) - 0.2));
  const hi = Math.max(lo + 1, Math.min(10, Math.ceil(Math.max(...values) + 0.2)));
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
  const lines = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i).map((value) => ({
    value, y: y(value), edge: BRACKET_EDGES.includes(value),
  }));
  const picks = [...new Set([0, 1, 2, 3].map((k) => Math.round((k * (n - 1)) / 3)))];
  const dates = picks.map((i) => {
    const day = parseDay(history.games[i].date);
    return { x: (i + 1) / n, text: day ? monthDay(day) : '' };
  });
  return { points, lines, startBelow: points[0].y > 0.5, dates };
}

// ---------------------------------------------------------------------------------------------
// Bracket: the counts the bracket rules look at
// ---------------------------------------------------------------------------------------------

export const POWER_RULE_KEYS = ['game_changers', 'fast_mana_game_changers', 'combos', 'tutors', 'mass_land_denial', 'extra_turns'] as const;
const POWER_RULE_TITLES: Record<PowerRuleKey, string> = { ...POWER_LIST_TITLES, fast_mana_game_changers: 'Fast mana Game Changers' };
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

/** The lines of Bracket, from the rules bracket's own counts; empty without a bracket. Fast mana Game Changers
 *  only when there are some. */
export function powerRuleRows(power: DeckPower, bracket: DeckBracket | null | undefined): PowerRuleRow[] {
  if (!bracket) return [];
  const reasons = bracket.reasons ?? [];
  return POWER_RULE_KEYS.flatMap((key): PowerRuleRow[] => {
    const row = powerRuleRow(power, bracket, reasons, key);
    return key === 'fast_mana_game_changers' && row.count === 0 ? [] : [row];
  });
}

function powerRuleRow(power: DeckPower, bracket: DeckBracket, reasons: readonly string[], key: PowerRuleKey): PowerRuleRow {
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
    return { key, title: POWER_RULE_TITLES[key], count: n, odds: text === '–' ? null : text, marked, groups, explain: 'combos' };
  }
  return { key, title: POWER_RULE_TITLES[key], count: n, odds: null, marked, groups, explain: null };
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
