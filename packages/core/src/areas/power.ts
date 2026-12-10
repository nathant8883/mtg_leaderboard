/**
 * Deck power: the Power tab on a deck and the pod's Power rankings.
 */
import type { DeckBracket } from '../types/decklist';
import type {
  DeckPower,
  PowerDot,
  PowerOpponent,
  PowerPerformance,
  PowerPreconMark,
  PowerRankedDeck,
  PowerSalt,
  PowerSaltItem,
} from '../types/power';
import { ordinal, rarityForPlace, type Rarity } from '../utils/rarity';
import { BRACKET_NAMES } from './stats';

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

/** "6–11" with its win rate "(35%)"; no rate before a game. */
export function recordFigure(wins: number, losses: number): PowerFigure & { key: 'record' } {
  const games = wins + losses;
  return games > 0
    ? { key: 'record', label: 'Record', value: `${wins}–${losses}`, after: `(${Math.round((wins / games) * 100)}%)` }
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
        title: 'Composite Power',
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
          'The line on the bar is the median of every Commander precon released since 2023, scored the same way.',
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

/** The bracket a power plays in: the band it sits in, a boundary counting as the band above it. */
export function powerBand(power: number): PowerBand['bracket'] {
  return (POWER_BANDS.find((band) => power < band.to) ?? POWER_BANDS[POWER_BANDS.length - 1]).bracket;
}

/** "Power 7–9": a band's share of the scale. */
export function powerBandRange(bracket: number): string {
  const band = POWER_BANDS.find((b) => b.bracket === bracket);
  return band ? `Power ${band.from}–${band.to}` : '';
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
}

export interface PileLayout {
  spots: PileSpot[];
  /** The pile's height: its tallest stack */
  height: number;
}

/** The pin's size and how far each level stands above the last. */
export const PILE_PIN = 24;
export const PILE_STEP = 26;

/** Every deck at its power along a map `width` wide, weakest first; a pin that would touch one already
 *  on its level goes up a level. Pins keep inside the map at its ends. */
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
    const x = Math.min(Math.max((stripLeft(deck.power) / 100) * width, pin / 2), Math.max(pin / 2, width - pin / 2));
    let level = 0;
    while (placed.some((p) => p.level === level && Math.abs(x - p.x) < pin + 1)) level += 1;
    placed.push({ x, level });
    return { deck_id: deck.deck_id, left: x - pin / 2, level, order: i };
  });
  const top = spots.reduce((most, spot) => Math.max(most, spot.level), 0);
  return { spots, height: spots.length > 0 ? top * step + pin : 0 };
}

/** The pile drops in when the page opens: each pin falls 70 from above with a slight overshoot, weakest
 *  first and the higher levels after, then the groups under it rise in one by one (ms). */
export const PILE_DROP = { start: 150, perDeck: 55, perLevel: 40, run: 420, fall: 70 } as const;
export const RANK_REVEAL = { start: 1700, each: 90, run: 380, rise: 14 } as const;

/** Cubic ease-out. */
export function easeOut(x: number): number {
  const t = Math.min(1, Math.max(0, x));
  return 1 - (1 - t) ** 3;
}

/** The fall: past its place by 6% at 70% of the way, then settled. */
export function pileBounce(x: number): number {
  const t = Math.min(1, Math.max(0, x));
  return t < 0.7 ? easeOut(t / 0.7) * 1.06 : 1.06 - 0.06 * easeOut((t - 0.7) / 0.3);
}

/** When a pin starts to fall, in ms from the page opening. */
export function pileDropDelay(spot: Pick<PileSpot, 'order' | 'level'>): number {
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
  const q = easeOut((t - rankRevealDelay(index)) / RANK_REVEAL.run);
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
