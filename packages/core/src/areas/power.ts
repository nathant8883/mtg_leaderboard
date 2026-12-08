/**
 * Deck power: the Power tab on a deck and the pod's Power rankings.
 */
import type { DeckBracket } from '../types/decklist';
import type { DeckPower, PowerDot, PowerOpponent, PowerPerformance, PowerRankedDeck, PowerSalt, PowerSaltItem } from '../types/power';
import { ordinal, rarityForPlace, type Rarity } from '../utils/rarity';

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

/** Each dot's place along the line in percent; this deck's dot comes last so it draws on top. */
export function stripDots(
  dots: readonly PowerDot[],
  deckId: string | null,
  viewerId: string | null,
  axis: StripAxis = POWER_AXIS,
): { left: number; kind: StripDotKind }[] {
  const span = axis.max - axis.min || 1;
  const place = (value: number) => Math.min(100, Math.max(0, ((value - axis.min) / span) * 100));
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
// What a metric means: the drawer a tap on it opens
// ---------------------------------------------------------------------------------------------

export const POWER_EXPLAINER_KEYS = ['composite', 'list', 'track', 'expected', 'edge', 'verdict', 'salt'] as const;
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
          'How strong the deck plays, from 1 to 10. It starts where the deck list puts it, then moves with every game, counting who was at the table.',
          'The list counts for about 8 games, so early on it carries a lot of the weight. The more the deck plays, the more its results decide.',
        ],
        deck: power.list == null
          ? 'This deck: no list, so this is its track record.'
          : power.games === 0
            ? 'This deck: no games yet, so this is its list.'
            : `This deck: a ${powerText(power.list)} list and ${power.games} games with a ${powerText(power.results)} track record.`,
      };
    case 'list':
      return {
        title: 'Deck list',
        paragraphs: [
          'How strong the list reads before a game is played, from 1 to 10.',
          'It counts what is in Construction: Game Changers, combos and how fast they win, fast mana, tutors, interaction, card draw, ramp that costs 2 or less, and a low average mana value.',
        ],
        deck: null,
      };
    case 'track':
      return {
        title: 'Track record',
        paragraphs: [
          'How strong the deck plays from its games alone, from 1 to 10. It works like Elo for Commander.',
          'Beating strong decks counts for more than beating weak ones, and a win at a bigger table counts for more than one at a smaller table. The first games move it the most.',
        ],
        deck: null,
      };
    case 'expected':
      return {
        title: 'Expected wins',
        paragraphs: ['How many of this deck\'s games an average deck would have won, in the same seats against the same opponents.'],
        deck: played ? `This deck won ${power.wins} of ${power.games}. An average deck would have won ${powerText(power.expected_wins)}.` : null,
      };
    case 'edge':
      return {
        title: 'Edge',
        paragraphs: ['How much more often this deck wins than an average deck would at the same tables: wins minus expected wins, over games played.'],
        deck: played
          ? `This deck wins ${percent(power.wins, power.games)}% of its games. An average deck would win ${percent(power.expected_wins!, power.games)}%.`
          : null,
      };
    case 'verdict':
      return {
        title: performanceText(power.performance) ?? 'Against the Meta',
        paragraphs: [
          'Overperforming or Underperforming means the deck\'s wins are further from its expected wins than luck alone usually takes a deck. On par means they are not.',
        ],
        deck: played ? `This deck: ${power.wins} wins, where an average deck would have ${powerText(power.expected_wins)}.` : null,
      };
    case 'salt': {
      const salt = power.salt;
      const place = salt?.rank == null ? null : salt.rank === 1 ? 'the saltiest' : `${ordinal(salt.rank)} saltiest`;
      return {
        title: 'Salt Sum',
        paragraphs: [
          'Every card\'s EDHREC salt score added up, the way Archidekt counts it. EDHREC players rate how much a card sours a game, from 0 to 4.',
          'The rank and the line compare it with every deck in the pod that has a list.',
        ],
        deck: salt?.total == null
          ? null
          : place
            ? `This deck: ${powerText(salt.total)}, ${place} of ${salt.ranked_of} lists in the pod.`
            : `This deck: ${powerText(salt.total)}.`,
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
  mass_land_denial: 'Mass land denial',
  extra_turns: 'Extra turns',
} as const;

export type PowerListKey = keyof typeof POWER_LIST_TITLES;

export interface PowerListRow {
  key: PowerListKey;
  title: string;
  /** Greys the row at 0 */
  count: number;
  /** What the row says at the right: the count, or the average mana value "2.6" */
  value: string;
  /** One of the things the deck's bracket rests on */
  marked: boolean;
  /** Card names, one group per strip of pictures (one per combo). Empty when hidden or none. */
  groups: string[][];
}

const FROM_BRACKET = ['game_changers', 'combos', 'mass_land_denial', 'extra_turns'] as const;

function count(value: number | null | undefined): number {
  return value != null && Number.isFinite(value) && value > 0 ? Math.trunc(value) : 0;
}

/** The eleven rows of Construction, zero rows included. */
export function powerListRows(power: DeckPower, bracket: DeckBracket | null | undefined): PowerListRow[] {
  const reasons = bracket?.reasons ?? [];
  return (Object.keys(POWER_LIST_TITLES) as PowerListKey[]).map((key) => {
    if (key === 'curve') {
      const average = power.average_mana_value;
      const known = average != null && Number.isFinite(average) && average > 0;
      // One decimal, as the Stats tab's mana curve writes it
      return { key, title: POWER_LIST_TITLES[key], count: known ? average : 0, value: known ? average.toFixed(1) : '–', marked: false, groups: [] };
    }
    let groups: string[][];
    let n: number;
    if ((FROM_BRACKET as readonly string[]).includes(key)) {
      const bracketKey = key as (typeof FROM_BRACKET)[number];
      if (bracketKey === 'combos') {
        groups = (bracket?.combos ?? []).map((combo) => [...combo.cards]).filter((cards) => cards.length > 0);
        n = count(bracket?.counts?.combos) || groups.length;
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
    const marked = reasons.includes(key)
      || (key === 'combos' && (reasons.includes('two_card_combos') || (reasons.includes('spellbook') && n > 0)));
    return { key, title: POWER_LIST_TITLES[key], count: n, value: String(n), marked, groups };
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

export type PowerFilter = 'all' | 'mine' | `b${number}`;

/** All decks, Mine, then one chip per bracket the ranking holds. */
export function powerFilters(decks: readonly PowerRankedDeck[]): { value: PowerFilter; label: string }[] {
  const brackets = [...new Set(decks.map((d) => d.bracket).filter((b): b is number => b != null))].sort((a, b) => a - b);
  return [
    { value: 'all', label: 'All decks' },
    { value: 'mine', label: 'Mine' },
    ...brackets.map((b) => ({ value: `b${b}` as PowerFilter, label: `B${b}` })),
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
  if (filter === 'mine') return viewerId ? ranked.filter(({ deck }) => deck.player_id === viewerId) : [];
  const bracket = Number(filter.slice(1));
  return ranked.filter(({ deck }) => deck.bracket === bracket);
}
