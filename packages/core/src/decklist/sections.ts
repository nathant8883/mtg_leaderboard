/**
 * A decklist as titled sections: boards in a fixed order, the main deck split
 * by the chosen grouping, cards sorted inside each. Ported from the web
 * decklist's Group and Sort controls so native lists read the same.
 *
 * Give it the cards to show: playedCards(cards) for the deck as played.
 */
import type { DecklistCard } from '../types/decklist';
import { countCards } from './playedCards';

export type DecklistGroupBy = 'type' | 'mana' | 'color' | 'none';
export type DecklistSortBy = 'name' | 'mana';

export const DECKLIST_GROUP_OPTIONS: { value: DecklistGroupBy; label: string }[] = [
  { value: 'type', label: 'Type' },
  { value: 'mana', label: 'Mana value' },
  { value: 'color', label: 'Colour' },
  { value: 'none', label: 'None' },
];

export const DECKLIST_SORT_OPTIONS: { value: DecklistSortBy; label: string }[] = [
  { value: 'name', label: 'Name' },
  { value: 'mana', label: 'Mana value' },
];

export const DEFAULT_DECKLIST_GROUP: DecklistGroupBy = 'type';
export const DEFAULT_DECKLIST_SORT: DecklistSortBy = 'name';

/** How the list draws its cards: their pictures in a grid, or one line each with its mana cost. */
export type DecklistShow = 'cards' | 'list';

export interface DecklistView {
  group: DecklistGroupBy;
  sort: DecklistSortBy;
  show: DecklistShow;
}

/** A saved list view, read back from storage: anything unrecognised falls back to the default */
export function normalizeDecklistView(value: unknown): DecklistView {
  const saved = (value && typeof value === 'object' ? value : {}) as { group?: unknown; sort?: unknown; show?: unknown };
  return {
    group: DECKLIST_GROUP_OPTIONS.find((option) => option.value === saved.group)?.value ?? DEFAULT_DECKLIST_GROUP,
    sort: DECKLIST_SORT_OPTIONS.find((option) => option.value === saved.sort)?.value ?? DEFAULT_DECKLIST_SORT,
    show: saved.show === 'list' ? 'list' : 'cards',
  };
}

export const DECKLIST_SOURCE_NAMES: Record<string, string> = { moxfield: 'Moxfield', manabox: 'ManaBox', archidekt: 'Archidekt' };

const BOARD_TITLES: Record<string, string> = {
  commander: 'Commander',
  companion: 'Companion',
  oathbreaker: 'Oathbreaker',
  signature_spell: 'Signature spell',
  sideboard: 'Sideboard',
  maybeboard: 'Maybeboard',
};

const BOARD_ORDER = ['commander', 'oathbreaker', 'signature_spell', 'companion', 'mainboard', 'sideboard', 'maybeboard'];

// Mainboard groups, most specific first ("Artifact Creature" is a creature, "Artifact Land" a land)
const TYPE_GROUPS: [string, string][] = [
  ['Creature', 'Creatures'],
  ['Planeswalker', 'Planeswalkers'],
  ['Battle', 'Battles'],
  ['Land', 'Lands'],
  ['Instant', 'Instants'],
  ['Sorcery', 'Sorceries'],
  ['Artifact', 'Artifacts'],
  ['Enchantment', 'Enchantments'],
];

const COLOR_GROUPS: [string, string][] = [
  ['W', 'White'], ['U', 'Blue'], ['B', 'Black'], ['R', 'Red'], ['G', 'Green'], ['M', 'Multicolor'], ['C', 'Colorless'],
];

type CardLine = Pick<DecklistCard, 'name' | 'quantity' | 'board' | 'type_line' | 'mana_value' | 'colors'>;

/** The front face's type line: a double-faced card is filed by the side you cast */
function frontType(card: Pick<DecklistCard, 'type_line'>): string {
  return (card.type_line || '').split('//')[0];
}

export function isLandCard(card: Pick<DecklistCard, 'type_line'>): boolean {
  return frontType(card).includes('Land');
}

/** "Creatures", "Lands", ... or "Other" */
export function cardTypeGroup(card: Pick<DecklistCard, 'type_line'>): string {
  const front = frontType(card);
  for (const [type, title] of TYPE_GROUPS) {
    if (front.includes(type)) return title;
  }
  return 'Other';
}

/** A board's heading: "Commander", "Signature spell"; unknown boards are tidied up ("attraction_deck" is "Attraction deck") */
export function boardTitle(board: string): string {
  return BOARD_TITLES[board] || board.replace(/_/g, ' ').replace(/^\w/, (ch) => ch.toUpperCase());
}

// One key per card for the chosen grouping, and the order the groups come in
function groupOf(card: CardLine, group: DecklistGroupBy): string {
  if (group === 'type') return cardTypeGroup(card);
  if (group === 'none') return 'Deck';
  if (isLandCard(card)) return 'Lands';
  if (group === 'mana') {
    const mv = Math.floor(card.mana_value ?? 0);
    return mv >= 7 ? '7+' : String(mv);
  }
  const colors = card.colors || [];
  const key = colors.length > 1 ? 'M' : colors[0] || 'C';
  return COLOR_GROUPS.find(([k]) => k === key)?.[1] || 'Colorless';
}

function groupOrder(group: DecklistGroupBy): string[] {
  if (group === 'type') return [...TYPE_GROUPS.map(([, title]) => title), 'Other'];
  if (group === 'mana') return ['0', '1', '2', '3', '4', '5', '6', '7+', 'Lands'];
  if (group === 'color') return [...COLOR_GROUPS.map(([, title]) => title), 'Lands'];
  return ['Deck'];
}

function groupTitle(group: DecklistGroupBy, key: string): string {
  return group === 'mana' && key !== 'Lands' ? `Mana value ${key}` : key;
}

export interface DecklistSection<T extends CardLine = DecklistCard> {
  key: string;
  title: string;
  cards: T[];
  /** Cards in the section, quantities added up */
  count: number;
}

export function buildDecklistSections<T extends CardLine>(
  cards: readonly T[],
  group: DecklistGroupBy = DEFAULT_DECKLIST_GROUP,
  sort: DecklistSortBy = DEFAULT_DECKLIST_SORT,
): DecklistSection<T>[] {
  const byName = (a: T, b: T) => a.name.localeCompare(b.name);
  const compare = sort === 'mana'
    ? (a: T, b: T) => (a.mana_value ?? 0) - (b.mana_value ?? 0) || byName(a, b)
    : byName;
  const sections: DecklistSection<T>[] = [];
  const add = (key: string, title: string, sectionCards: T[]) =>
    sections.push({ key, title, cards: sectionCards, count: countCards(sectionCards) });

  const boards = [...new Set(cards.map((c) => c.board))].sort(
    (a, b) => (BOARD_ORDER.indexOf(a) + 1 || 99) - (BOARD_ORDER.indexOf(b) + 1 || 99),
  );
  for (const board of boards) {
    const boardCards = cards.filter((c) => c.board === board).sort(compare);
    if (board === 'mainboard') {
      for (const key of groupOrder(group)) {
        const groupCards = boardCards.filter((c) => groupOf(c, group) === key);
        if (groupCards.length) add(`main-${key}`, groupTitle(group, key), groupCards);
      }
    } else {
      add(board, boardTitle(board), boardCards);
    }
  }
  return sections;
}

const MANA_SYMBOL = /\{([^}]+)\}/g;

/**
 * A card's mana cost as symbols, one list per face shown: "{2}{W/U}" is
 * [["2", "W/U"]]. Split cards show both halves; double-faced cards show the
 * face you cast. Empty when the card has no cost.
 */
/**
 * Scryfall's picture of one mana symbol, by the text inside its braces: "2", "W", "W/U", "2/W",
 * "W/P", "X", "C", "S". Scryfall names the file after the symbol without its slashes.
 */
export function manaSymbolUrl(symbol: string): string {
  return `https://svgs.scryfall.io/card-symbols/${encodeURIComponent(symbol.replace(/\//g, '').toUpperCase())}.svg`;
}

export function manaCostSymbols(card: Pick<DecklistCard, 'mana_cost' | 'layout'>): string[][] {
  if (!card.mana_cost) return [];
  const faces = card.layout === 'split' ? card.mana_cost.split(' // ') : [card.mana_cost.split(' // ')[0]];
  if (!faces.some(Boolean)) return [];
  return faces.map((face) => [...face.matchAll(MANA_SYMBOL)].map((match) => match[1]));
}
