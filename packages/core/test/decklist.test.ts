import { describe, expect, it } from 'vitest';
import {
  DECKLIST_GROUP_OPTIONS,
  DECKLIST_SORT_OPTIONS,
  DECKLIST_SOURCE_NAMES,
  DEFAULT_DECKLIST_GROUP,
  DEFAULT_DECKLIST_SORT,
  PLAYED_BOARDS,
  boardTitle,
  buildDecklistSections,
  cardTypeGroup,
  countCards,
  isLandCard,
  isPlayedBoard,
  manaCostSymbols,
  normalizeDecklistView,
  manaSymbolUrl,
  parseDecklistDate,
  playedCards,
  type DeckBracket,
  type DeckStats,
  type Decklist,
  type DecklistCard,
  type DecklistVersion,
  type DecklistVersionDetail,
} from '../src';

function card(name: string, extra: Partial<DecklistCard> = {}): DecklistCard {
  return {
    name,
    name_key: name.toLowerCase(),
    quantity: 1,
    board: 'mainboard',
    foil: false,
    color_identity: [],
    ...extra,
  };
}

/** A small list with every kind of board and card the grouping has a rule for */
const CARDS: DecklistCard[] = [
  card('Sol Ring', { type_line: 'Artifact', mana_value: 1, colors: [] }),
  card('Island', { quantity: 9, type_line: 'Basic Land — Island', mana_value: 0, colors: [] }),
  card('Narset, Enlightened Master', { board: 'commander', type_line: 'Legendary Creature — Human Monk', mana_value: 6, colors: ['U', 'R', 'W'] }),
  card('Time Warp', { type_line: 'Sorcery', mana_value: 5, colors: ['U'] }),
  card('Counterspell', { type_line: 'Instant', mana_value: 2, colors: ['U'] }),
  card('Solemn Simulacrum', { type_line: 'Artifact Creature — Golem', mana_value: 4, colors: [] }),
  card('Seat of the Synod', { type_line: 'Artifact Land', mana_value: 0, colors: [] }),
  card('Lightning Helix', { type_line: 'Instant', mana_value: 2, colors: ['R', 'W'] }),
  card('Emrakul, the Promised End', { type_line: 'Legendary Creature — Eldrazi', mana_value: 13, colors: [] }),
  card('Teferi, Hero of Dominaria', { type_line: 'Legendary Planeswalker — Teferi', mana_value: 5, colors: ['W', 'U'] }),
  card('Rhystic Study', { type_line: 'Enchantment', mana_value: 3, colors: ['U'] }),
  card('Sea Gate Restoration', { type_line: 'Sorcery // Land', mana_value: 7, colors: ['U'], layout: 'modal_dfc' }),
  card('Swords to Plowshares', { type_line: 'Instant', mana_value: 1, colors: ['W'] }),
  card('Mystery Card', { type_line: null, mana_value: null }),
  card('Force of Will', { board: 'sideboard', type_line: 'Instant', mana_value: 5, colors: ['U'] }),
  card('Mana Drain', { board: 'maybeboard', quantity: 2, type_line: 'Instant', mana_value: 2, colors: ['U'] }),
  card('Lutri, the Spellchaser', { board: 'companion', type_line: 'Legendary Creature — Elemental Otter', mana_value: 3, colors: ['U', 'R'] }),
];

describe('playedCards', () => {
  it('keeps the commander and the main deck only, as the backend\'s played() does', () => {
    expect([...PLAYED_BOARDS].sort()).toEqual(['commander', 'mainboard']);
    const played = playedCards(CARDS);
    expect(new Set(played.map((c) => c.board))).toEqual(new Set(['commander', 'mainboard']));
    expect(played.map((c) => c.name)).not.toContain('Force of Will');
    expect(played.map((c) => c.name)).not.toContain('Mana Drain');
    expect(played.map((c) => c.name)).not.toContain('Lutri, the Spellchaser');
    expect(played).toHaveLength(14);
  });

  it('skips maybe boards, side boards and every other board', () => {
    for (const board of ['maybeboard', 'sideboard', 'companion', 'signature_spell', 'oathbreaker', 'attraction', 'tokens', '']) {
      expect(isPlayedBoard(board)).toBe(false);
      expect(playedCards([card('X', { board })])).toEqual([]);
    }
    expect(isPlayedBoard('commander')).toBe(true);
    expect(isPlayedBoard('mainboard')).toBe(true);
  });

  it('keeps the order and the cards themselves, and leaves the list alone', () => {
    const before = [...CARDS];
    const played = playedCards(CARDS);
    expect(played[0]).toBe(CARDS[0]);
    expect(played.map((c) => c.name)).toEqual(CARDS.filter((c) => c.board === 'commander' || c.board === 'mainboard').map((c) => c.name));
    expect(CARDS).toEqual(before);
  });

  it('takes a missing list as empty', () => {
    expect(playedCards(null)).toEqual([]);
    expect(playedCards(undefined)).toEqual([]);
    expect(playedCards([])).toEqual([]);
  });

  it('works on anything with a board, such as version changes', () => {
    const changes = [
      { name: 'Opt', board: 'mainboard', quantity: 1 },
      { name: 'Duress', board: 'sideboard', quantity: 2 },
    ];
    expect(playedCards(changes)).toEqual([{ name: 'Opt', board: 'mainboard', quantity: 1 }]);
  });
});

describe('countCards', () => {
  it('adds up quantities', () => {
    expect(countCards(CARDS)).toBe(26);
    expect(countCards(playedCards(CARDS))).toBe(22);
    expect(countCards([])).toBe(0);
    expect(countCards(null)).toBe(0);
  });
});

describe('card grouping rules', () => {
  it('files a card under its most specific type', () => {
    expect(cardTypeGroup({ type_line: 'Legendary Creature — Human Monk' })).toBe('Creatures');
    expect(cardTypeGroup({ type_line: 'Artifact Creature — Golem' })).toBe('Creatures');
    expect(cardTypeGroup({ type_line: 'Enchantment Creature — God' })).toBe('Creatures');
    expect(cardTypeGroup({ type_line: 'Artifact Land' })).toBe('Lands');
    expect(cardTypeGroup({ type_line: 'Legendary Planeswalker — Teferi' })).toBe('Planeswalkers');
    expect(cardTypeGroup({ type_line: 'Battle — Siege' })).toBe('Battles');
    expect(cardTypeGroup({ type_line: 'Instant' })).toBe('Instants');
    expect(cardTypeGroup({ type_line: 'Sorcery' })).toBe('Sorceries');
    expect(cardTypeGroup({ type_line: 'Artifact — Equipment' })).toBe('Artifacts');
    expect(cardTypeGroup({ type_line: 'Enchantment — Aura' })).toBe('Enchantments');
    expect(cardTypeGroup({ type_line: 'Conspiracy' })).toBe('Other');
    expect(cardTypeGroup({ type_line: null })).toBe('Other');
    expect(cardTypeGroup({})).toBe('Other');
  });

  it('files a double-faced card by its front face', () => {
    expect(cardTypeGroup({ type_line: 'Sorcery // Land' })).toBe('Sorceries');
    expect(cardTypeGroup({ type_line: 'Land // Creature — Elemental' })).toBe('Lands');
    expect(isLandCard({ type_line: 'Sorcery // Land' })).toBe(false);
    expect(isLandCard({ type_line: 'Basic Land — Island' })).toBe(true);
    expect(isLandCard({ type_line: 'Artifact Land' })).toBe(true);
    expect(isLandCard({ type_line: null })).toBe(false);
  });

  it('titles a board', () => {
    expect(boardTitle('commander')).toBe('Commander');
    expect(boardTitle('signature_spell')).toBe('Signature spell');
    expect(boardTitle('sideboard')).toBe('Sideboard');
    expect(boardTitle('maybeboard')).toBe('Maybeboard');
    expect(boardTitle('companion')).toBe('Companion');
    expect(boardTitle('oathbreaker')).toBe('Oathbreaker');
    // A board the app has no name for
    expect(boardTitle('attraction_deck')).toBe('Attraction deck');
  });
});

describe('buildDecklistSections', () => {
  const titles = (sections: { title: string }[]) => sections.map((s) => s.title);
  const names = (sections: { title: string; cards: { name: string }[] }[], title: string) =>
    sections.find((s) => s.title === title)?.cards.map((c) => c.name);

  it('by type (the default): the commander, then the main deck by type in a fixed order', () => {
    const sections = buildDecklistSections(playedCards(CARDS));
    expect(titles(sections)).toEqual([
      'Commander', 'Creatures', 'Planeswalkers', 'Lands', 'Instants', 'Sorceries', 'Artifacts', 'Enchantments', 'Other',
    ]);
    expect(sections.map((s) => s.key)).toEqual([
      'commander', 'main-Creatures', 'main-Planeswalkers', 'main-Lands', 'main-Instants', 'main-Sorceries', 'main-Artifacts', 'main-Enchantments', 'main-Other',
    ]);
    expect(names(sections, 'Commander')).toEqual(['Narset, Enlightened Master']);
    expect(names(sections, 'Creatures')).toEqual(['Emrakul, the Promised End', 'Solemn Simulacrum']);
    expect(names(sections, 'Lands')).toEqual(['Island', 'Seat of the Synod']);
    expect(names(sections, 'Instants')).toEqual(['Counterspell', 'Lightning Helix', 'Swords to Plowshares']);
    expect(names(sections, 'Sorceries')).toEqual(['Sea Gate Restoration', 'Time Warp']);
    expect(names(sections, 'Other')).toEqual(['Mystery Card']);
    expect(buildDecklistSections(playedCards(CARDS), 'type', 'name')).toEqual(sections);
  });

  it('counts the cards in each section, quantities added up', () => {
    const sections = buildDecklistSections(playedCards(CARDS));
    expect(Object.fromEntries(sections.map((s) => [s.title, s.count]))).toEqual({
      Commander: 1, Creatures: 2, Planeswalkers: 1, Lands: 10, Instants: 3, Sorceries: 2, Artifacts: 1, Enchantments: 1, Other: 1,
    });
    expect(sections.reduce((sum, s) => sum + s.count, 0)).toBe(countCards(playedCards(CARDS)));
  });

  it('by mana value: one section a value, 7 and up together, lands last', () => {
    const sections = buildDecklistSections(playedCards(CARDS), 'mana');
    expect(titles(sections)).toEqual([
      'Commander', 'Mana value 0', 'Mana value 1', 'Mana value 2', 'Mana value 3', 'Mana value 4', 'Mana value 5', 'Mana value 7+', 'Lands',
    ]);
    expect(sections.map((s) => s.key).slice(1)).toEqual(['main-0', 'main-1', 'main-2', 'main-3', 'main-4', 'main-5', 'main-7+', 'main-Lands']);
    // No mana value reads as 0
    expect(names(sections, 'Mana value 0')).toEqual(['Mystery Card']);
    expect(names(sections, 'Mana value 1')).toEqual(['Sol Ring', 'Swords to Plowshares']);
    expect(names(sections, 'Mana value 7+')).toEqual(['Emrakul, the Promised End', 'Sea Gate Restoration']);
    expect(names(sections, 'Lands')).toEqual(['Island', 'Seat of the Synod']);
  });

  it('rounds a half mana value down', () => {
    const sections = buildDecklistSections([card('Little Girl', { type_line: 'Creature — Human Child', mana_value: 0.5 })], 'mana');
    expect(titles(sections)).toEqual(['Mana value 0']);
  });

  it('by colour: W U B R G, multicolour, colourless, lands last', () => {
    const sections = buildDecklistSections(playedCards(CARDS), 'color');
    expect(titles(sections)).toEqual(['Commander', 'White', 'Blue', 'Multicolor', 'Colorless', 'Lands']);
    expect(names(sections, 'White')).toEqual(['Swords to Plowshares']);
    expect(names(sections, 'Blue')).toEqual(['Counterspell', 'Rhystic Study', 'Sea Gate Restoration', 'Time Warp']);
    expect(names(sections, 'Multicolor')).toEqual(['Lightning Helix', 'Teferi, Hero of Dominaria']);
    expect(names(sections, 'Colorless')).toEqual(['Emrakul, the Promised End', 'Mystery Card', 'Sol Ring', 'Solemn Simulacrum']);
    const all = buildDecklistSections(
      ['W', 'U', 'B', 'R', 'G'].map((c) => card(c, { type_line: 'Instant', colors: [c] })),
      'color',
    );
    expect(titles(all)).toEqual(['White', 'Blue', 'Black', 'Red', 'Green']);
  });

  it('ungrouped: the main deck as one section', () => {
    const sections = buildDecklistSections(playedCards(CARDS), 'none');
    expect(titles(sections)).toEqual(['Commander', 'Deck']);
    expect(sections[1].key).toBe('main-Deck');
    expect(sections[1].cards).toHaveLength(13);
    expect(sections[1].cards[0].name).toBe('Counterspell');
  });

  it('sorts by name, or by mana value then name', () => {
    const byName = buildDecklistSections(playedCards(CARDS), 'none', 'name')[1].cards.map((c) => c.name);
    expect(byName).toEqual([...byName].sort((a, b) => a.localeCompare(b)));
    const byMana = buildDecklistSections(playedCards(CARDS), 'none', 'mana')[1].cards.map((c) => [c.mana_value ?? 0, c.name]);
    expect(byMana.slice(0, 6)).toEqual([
      [0, 'Island'], [0, 'Mystery Card'], [0, 'Seat of the Synod'], [1, 'Sol Ring'], [1, 'Swords to Plowshares'], [2, 'Counterspell'],
    ]);
    expect(byMana[byMana.length - 1]).toEqual([13, 'Emrakul, the Promised End']);
    // Sorting applies inside a group too
    const instants = buildDecklistSections(playedCards(CARDS), 'type', 'mana').find((s) => s.title === 'Instants');
    expect(instants?.cards.map((c) => c.name)).toEqual(['Swords to Plowshares', 'Counterspell', 'Lightning Helix']);
  });

  it('puts boards in a fixed order when given more than the played cards', () => {
    const sections = buildDecklistSections(
      [
        card('A', { board: 'maybeboard' }),
        card('B', { board: 'attraction_deck' }),
        card('C', { board: 'sideboard' }),
        card('D', { board: 'mainboard', type_line: 'Instant' }),
        card('E', { board: 'companion' }),
        card('F', { board: 'signature_spell' }),
        card('G', { board: 'oathbreaker' }),
        card('H', { board: 'commander' }),
      ],
    );
    expect(titles(sections)).toEqual([
      'Commander', 'Oathbreaker', 'Signature spell', 'Companion', 'Instants', 'Sideboard', 'Maybeboard', 'Attraction deck',
    ]);
  });

  it('leaves out empty groups and does not reorder the list it was given', () => {
    const cards = [card('Zap', { type_line: 'Instant' }), card('Arc', { type_line: 'Instant' })];
    const sections = buildDecklistSections(cards);
    expect(titles(sections)).toEqual(['Instants']);
    expect(sections[0].cards.map((c) => c.name)).toEqual(['Arc', 'Zap']);
    expect(cards.map((c) => c.name)).toEqual(['Zap', 'Arc']);
    expect(buildDecklistSections([])).toEqual([]);
  });
});

describe('group and sort choices', () => {
  it('offers the web decklist\'s options and defaults', () => {
    expect(DECKLIST_GROUP_OPTIONS).toEqual([
      { value: 'type', label: 'Type' },
      { value: 'mana', label: 'Mana value' },
      { value: 'color', label: 'Colour' },
      { value: 'none', label: 'None' },
    ]);
    expect(DECKLIST_SORT_OPTIONS).toEqual([
      { value: 'name', label: 'Name' },
      { value: 'mana', label: 'Mana value' },
    ]);
    expect([DEFAULT_DECKLIST_GROUP, DEFAULT_DECKLIST_SORT]).toEqual(['type', 'name']);
    expect(DECKLIST_SOURCE_NAMES).toEqual({ moxfield: 'Moxfield', manabox: 'ManaBox', archidekt: 'Archidekt' });
  });

  it('reads a saved choice back, falling back to the defaults', () => {
    expect(normalizeDecklistView({ group: 'mana', sort: 'mana' })).toEqual({ group: 'mana', sort: 'mana', show: 'cards' });
    expect(normalizeDecklistView({ group: 'color' })).toEqual({ group: 'color', sort: 'name', show: 'cards' });
    expect(normalizeDecklistView({ group: 'rarity', sort: 'price' })).toEqual({ group: 'type', sort: 'name', show: 'cards' });
    expect(normalizeDecklistView({ group: 'none', sort: 'name', extra: true })).toEqual({ group: 'none', sort: 'name', show: 'cards' });
    expect(normalizeDecklistView({ show: 'list' })).toEqual({ group: 'type', sort: 'name', show: 'list' });
    expect(normalizeDecklistView({ show: 'grid' }).show).toBe('cards');
    for (const junk of [null, undefined, '', 'type', 7, [], {}]) {
      expect(normalizeDecklistView(junk)).toEqual({ group: 'type', sort: 'name', show: 'cards' });
    }
  });
});

describe('manaCostSymbols', () => {
  it('splits a cost into its symbols', () => {
    expect(manaCostSymbols({ mana_cost: '{2}{U}{U}' })).toEqual([['2', 'U', 'U']]);
    expect(manaCostSymbols({ mana_cost: '{X}{R}' })).toEqual([['X', 'R']]);
    expect(manaCostSymbols({ mana_cost: '{2}{W/U}{G/P}' })).toEqual([['2', 'W/U', 'G/P']]);
    expect(manaCostSymbols({ mana_cost: '{0}' })).toEqual([['0']]);
  });

  it('shows both halves of a split card and only the front of a double-faced one', () => {
    expect(manaCostSymbols({ mana_cost: '{1}{R} // {3}{U}', layout: 'split' })).toEqual([['1', 'R'], ['3', 'U']]);
    expect(manaCostSymbols({ mana_cost: '{1}{G} // {3}{G}{G}', layout: 'modal_dfc' })).toEqual([['1', 'G']]);
    expect(manaCostSymbols({ mana_cost: '{4}{U}{U}{U} // ', layout: 'modal_dfc' })).toEqual([['4', 'U', 'U', 'U']]);
  });

  it('is empty when there is no cost', () => {
    expect(manaCostSymbols({})).toEqual([]);
    expect(manaCostSymbols({ mana_cost: null })).toEqual([]);
    expect(manaCostSymbols({ mana_cost: '' })).toEqual([]);
    // A land on the front of a double-faced card
    expect(manaCostSymbols({ mana_cost: ' // {2}{G}', layout: 'modal_dfc' })).toEqual([]);
  });
});

describe('parseDecklistDate', () => {
  it('reads the API\'s zoneless dates as UTC', () => {
    expect(parseDecklistDate('2026-12-06T18:30:00')?.toISOString()).toBe('2026-12-06T18:30:00.000Z');
    expect(parseDecklistDate('2026-12-06T18:30:00.123456')?.toISOString()).toBe('2026-12-06T18:30:00.123Z');
  });

  it('respects a zone when there is one', () => {
    expect(parseDecklistDate('2026-12-06T18:30:00Z')?.toISOString()).toBe('2026-12-06T18:30:00.000Z');
    expect(parseDecklistDate('2026-12-06T18:30:00+02:00')?.toISOString()).toBe('2026-12-06T16:30:00.000Z');
    expect(parseDecklistDate('2026-12-06T18:30:00-0500')?.toISOString()).toBe('2026-12-06T23:30:00.000Z');
  });

  it('reads a bare day as that day', () => {
    expect(parseDecklistDate('2026-12-06')?.toISOString()).toBe('2026-12-06T00:00:00.000Z');
  });

  it('is null for no date or one it cannot read', () => {
    expect(parseDecklistDate(null)).toBeNull();
    expect(parseDecklistDate(undefined)).toBeNull();
    expect(parseDecklistDate('')).toBeNull();
    expect(parseDecklistDate('yesterday')).toBeNull();
  });
});

describe('decklist response types', () => {
  it('describe what the routes return', () => {
    // Shapes as the backend builds them (routers/decklists.py, services/decklists/stats.py and bracket.py)
    const decklist: Decklist = {
      deck_id: 'd1',
      source: 'moxfield',
      url: 'https://moxfield.com/decks/abc',
      source_name: 'Extra Turns, Sorry',
      visibility: 'shown',
      version: 3,
      card_count: 100,
      cards: CARDS,
      linked_at: '2026-11-01T10:00:00',
      last_checked_at: '2026-12-06T03:00:00',
      last_changed_at: '2026-11-20T03:00:00',
      is_owner: true,
      next_check_at: '2026-12-07T03:00:00',
      last_error: null,
      last_error_at: null,
    };
    const stats: DeckStats = {
      card_count: 100,
      curve: [{ mana_value: 0, W: 0, U: 1, B: 0, R: 0, G: 0, M: 0, C: 2 }],
      average_mana_value: 3.1,
      total_mana_value: 196,
      nonland_count: 63,
      pips: { W: 10, U: 31.5, B: 0, R: 9.5, G: 0, C: 0, generic: 88 },
      production: { W: 12, U: 22, B: 0, R: 11, G: 0, C: 9 },
      producer_count: 47,
      types: { Creature: 14, Instant: 18, Land: 37 },
    };
    const bracket: DeckBracket = {
      bracket: 4,
      reasons: ['6 Game Changers'],
      game_changers: ['Rhystic Study'],
      extra_turns: ['Time Warp'],
      mass_land_denial: [],
      tutors: [],
      combos: [{ cards: ['A', 'B'], two_card: true, results: ['Infinite turns'] }],
      counts: { game_changers: 1, extra_turns: 1, mass_land_denial: 0, tutors: 0, combos: 1 },
      cards_hidden: false,
      spellbook: true,
      rules: 2,
      source: 'moxfield',
      source_bracket: 4,
      source_auto_bracket: 3,
    };
    const version: DecklistVersion = {
      number: 3,
      created_at: '2026-11-20T03:00:00',
      source: 'moxfield',
      url: decklist.url,
      card_count: 100,
      added: [{ name: 'Time Warp', board: 'mainboard', quantity: 1 }],
      removed: [{ name: 'Opt', board: 'mainboard', quantity: 1 }],
    };
    const detail: DecklistVersionDetail = { ...version, cards: CARDS };

    expect(countCards(playedCards(decklist.cards))).toBe(22);
    expect(stats.curve[0].mana_value + bracket.bracket + version.number).toBe(7);
    expect(playedCards(detail.cards)).toHaveLength(14);
    expect(parseDecklistDate(version.created_at)?.getUTCHours()).toBe(3);
  });
});

describe('manaSymbolUrl', () => {
  it("names Scryfall's file after the symbol without its slashes", () => {
    expect(manaSymbolUrl('2')).toBe('https://svgs.scryfall.io/card-symbols/2.svg');
    expect(manaSymbolUrl('W/U')).toBe('https://svgs.scryfall.io/card-symbols/WU.svg');
    expect(manaSymbolUrl('2/W')).toBe('https://svgs.scryfall.io/card-symbols/2W.svg');
    expect(manaSymbolUrl('g/p')).toBe('https://svgs.scryfall.io/card-symbols/GP.svg');
  });
});
