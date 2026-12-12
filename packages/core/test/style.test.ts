import { describe, expect, it } from 'vitest';

import {
  styleColours,
  shapeReach,
  styleCommanders,
  saltTier,
  styleSalt,
  styleSynergy,
  styleTypes,
  typeCells,
  SHAPE_RING,
  styleColourRing,
  styleShape,
  styleStandouts,
  styleRead,
  styleSpeedWord,
  styleStrategies,
  type PlayerStyle,
  type StyleCounts,
  type StyleTypes,
  type StyleDeck,
} from '../src';

const deck = (id: string, over: Partial<StyleDeck> = {}): StyleDeck => ({
  deck_id: id, deck_name: id, speed: 0.25, interaction: 0.5, strategy: 'midrange', colors: ['U', 'B'], bracket: 3, list: 5, counts: counts(), commander_image_url: `art-${id}`, types: types(), synergy: 0.5, salt: 40, ...over,
});
function types(over: Partial<StyleTypes> = {}): StyleTypes {
  return { lands: 36, creatures: 28, spells: 19, artifacts: 10, enchantments: 6, planeswalkers: 0, ...over };
}
function counts(over: Partial<StyleCounts> = {}): StyleCounts {
  return { game_changers: 1, combos: 0, fast_mana: 0, tutors: 1, interaction: 10, free_interaction: 0, draw_engines: 6, ramp: 8, combo_odds: 0, curve: 3, ...over };
}
const pod = {
  decks: 20,
  speed: { mean: 0.25, sd: 0.1, min: 0.05, max: 0.45 },
  interaction: { mean: 0.5, sd: 0.2, min: 0.1, max: 0.9 },
  list: { mean: 5, sd: 1, min: 3, max: 7 },
  counts: {
    game_changers: { mean: 1, sd: 1, min: 0, max: 3 },
    combos: { mean: 0.3, sd: 0.5, min: 0, max: 3 },
    fast_mana: { mean: 0.1, sd: 0.3, min: 0, max: 2 },
    tutors: { mean: 1.6, sd: 1, min: 0, max: 6 },
    interaction: { mean: 10, sd: 4, min: 5, max: 20 },
    free_interaction: { mean: 0.6, sd: 1, min: 0, max: 4 },
    draw_engines: { mean: 8, sd: 4, min: 1, max: 20 },
    ramp: { mean: 8, sd: 3, min: 2, max: 14 },
    combo_odds: { mean: 0.04, sd: 0.1, min: 0, max: 0.4 },
    curve: { mean: 3.4, sd: 0.4, min: 2.6, max: 4.4 },
  },
  types: {
    lands: { mean: 35.8, sd: 2.5, min: 29, max: 42 },
    creatures: { mean: 27.6, sd: 7.5, min: 9, max: 39 },
    spells: { mean: 18.9, sd: 6.2, min: 9, max: 32 },
    artifacts: { mean: 10.9, sd: 7.2, min: 3, max: 40 },
    enchantments: { mean: 8.6, sd: 4.8, min: 2, max: 30 },
    planeswalkers: { mean: 0.4, sd: 0.6, min: 0, max: 2 },
  },
  synergy: { mean: 0.48, sd: 0.1, min: 0.2, max: 0.8 },
  salt: { mean: 40.3, sd: 8, min: 24, max: 56 },
  salts: [24, 40, 56],
};
const style = (decks: StyleDeck[], player = 'me'): PlayerStyle => ({ player_id: player, decks, pod });

describe('style', () => {
  it('reads Fast or Slow only when Speed leans half a spread from the pod', () => {
    expect(styleSpeedWord(style([deck('a', { speed: 0.31 })]))).toBe('Fast');
    expect(styleSpeedWord(style([deck('a', { speed: 0.29 })]))).toBeNull();
    expect(styleSpeedWord(style([deck('a', { speed: 0.19 })]))).toBe('Slow');
    expect(styleSpeedWord(style([]))).toBeNull();
  });

  it('counts decks per strategy, ties going to the specific word over Midrange', () => {
    const decks = [deck('a', { strategy: 'creatures' }), deck('b'), deck('c', { strategy: 'creatures' }), deck('d'), deck('e', { strategy: 'combo' })];
    expect(styleStrategies(decks).map((r) => [r.label, r.count])).toEqual([['Creatures', 2], ['Midrange', 2], ['Combo', 1]]);
    expect(styleStrategies([])).toEqual([]);
  });

  it('reads the title from Speed and the main strategy', () => {
    expect(styleRead(style([deck('a', { speed: 0.4, strategy: 'combo' }), deck('b', { speed: 0.4, strategy: 'combo' })]))).toEqual({ title: 'Fast combo' });
    expect(styleRead(style([deck('a')]))).toEqual({ title: 'Midrange' });
    expect(styleRead(style([]))).toBeNull();
  });


  it('puts each spoke out by how far they lean from the pod, the pod on its ring', () => {
    expect(shapeReach(0)).toBeCloseTo(SHAPE_RING);
    expect(shapeReach(1)).toBeCloseTo(88 / 92);
    expect(shapeReach(5)).toBe(1);
    expect(shapeReach(-5)).toBeCloseTo(12 / 92);
    const theirs = style([deck('a', { list: 6, counts: counts({ interaction: 14 }) })], 'jess');
    const mine = style([deck('c', { list: 4 })], 'me');
    const spokes = styleShape(theirs, mine);
    expect(spokes.map((s) => s.label)).toEqual([
      'Speed', 'Deck list', 'Game Changers', 'Combo by turn 6', 'Tutors', 'Interaction', 'Free interaction', 'Card draw', 'Cheap ramp', 'Curve',
    ]);
    const list = spokes.find((s) => s.key === 'list')!;
    expect(list.value).toBe('6.0');
    expect(list.theirs).toBeCloseTo(shapeReach(1));
    expect(list.mine).toBeCloseTo(shapeReach(-1));
    expect(spokes.find((s) => s.key === 'speed')?.value).toBe('');
    expect(spokes.find((s) => s.key === 'combo_odds')?.value).toBe('0%');
    expect(styleShape(mine, mine).every((s) => s.mine == null)).toBe(true);
    expect(styleShape(style([]), null)).toEqual([]);
  });

  it('names the three traits furthest from the pod, with numbers', () => {
    const theirs = style([deck('a', { list: 6, counts: counts({ interaction: 18, curve: 3.2, tutors: 1.6, combos: 0.3, free_interaction: 0.6, draw_engines: 8 }) })], 'jess');
    const mine = style([deck('c', { counts: counts({ interaction: 9 }) })], 'me');
    const rows = styleStandouts(theirs, mine);
    expect(rows.map((r) => r.words)).toEqual(['More interaction', 'Higher Deck list', 'Lower curve']);
    expect(rows[0]).toMatchObject({ up: true, theirs: '18.0', mine: '9.0', pod: '10.0' });
    expect(rows[2]).toMatchObject({ up: false, theirs: '3.2', pod: '3.4' });
  });

  it('shares the colour ring out by colour, from the top', () => {
    const ring = styleColourRing([deck('a', { colors: ['U', 'B'] }), deck('b', { colors: ['U'] })]);
    expect(ring).toEqual([
      { color: 'U', count: 2, start: 0, end: 2 / 3 },
      { color: 'B', count: 1, start: 2 / 3, end: 1 },
    ]);
  });

  it('shows up to seven commanders and counts the rest', () => {
    const decks = Array.from({ length: 9 }, (_, i) => deck(`d${i}`, i === 2 ? { commander_image_url: null } : {}));
    const row = styleCommanders(decks);
    expect(row.arts).toHaveLength(7);
    expect(row.more).toBe(1);
    expect(row.arts.map((a) => a.deckId)).not.toContain('d2');
  });

  it('shares 99 squares out by type and sets their 99 against the pod', () => {
    expect(typeCells({ lands: 36, creatures: 28, spells: 19, artifacts: 10, enchantments: 6, planeswalkers: 0 })).toHaveLength(99);
    const cells = typeCells({ lands: 1, creatures: 1, spells: 1, artifacts: 0, enchantments: 0, planeswalkers: 0 });
    expect(cells.filter((c) => c === 'lands')).toHaveLength(33);
    expect(typeCells({ lands: 0, creatures: 0, spells: 0, artifacts: 0, enchantments: 0, planeswalkers: 0 })).toEqual([]);
    const theirs = style([deck('a', { types: types({ creatures: 34 }) })], 'jess');
    const mine = style([deck('b')], 'me');
    const result = styleTypes(theirs, mine)!;
    expect(result.rows.find((r) => r.key === 'creatures')).toMatchObject({ theirs: '34.0', mine: '28.0', pod: '27.6', difference: '+6.4', up: true });
    expect(result.rows.find((r) => r.key === 'lands')?.difference).toBeNull();
    expect(result.theirs).toHaveLength(99);
    expect(result.mine).toHaveLength(99);
    expect(styleTypes(mine, mine)?.mine).toBeNull();
  });

  it('puts each deck on a synergy dial from the pod\'s least on-theme list to its most', () => {
    const theirs = style([deck('a', { synergy: 0.7 }), deck('b', { synergy: 0.5 }), deck('c', { synergy: null })], 'jess');
    const mine = style([deck('d', { synergy: 0.3 })], 'me');
    const dial = styleSynergy(theirs, mine)!;
    // The pod's lists run 0.2 to 0.8
    expect(dial.decks.map((d) => d.deckId)).toEqual(['b', 'a']);
    expect(dial.decks.map((d) => d.place)).toEqual([expect.closeTo(0.5), expect.closeTo(5 / 6)]);
    expect(dial.theirs).toBeCloseTo(4 / 6);
    expect(dial.mine).toBeCloseTo(1 / 6);
    expect(dial.mineDecks[0]).toBeCloseTo(1 / 6);
    expect(dial.pod).toBeCloseTo(0.28 / 0.6);
    expect(styleSynergy(style([deck('x', { synergy: null })]), null)).toBeNull();
  });

  it('reads salt as a tier, with every list on a strip across the three', () => {
    expect([30, 35, 44.9, 45, 60].map((v) => saltTier(v).label)).toEqual(['Friendly', 'Mild', 'Mild', 'Salty', 'Salty']);
    const theirs = { ...style([deck('a', { salt: 50 }), deck('b', { salt: 44 })], 'jess'), saltiest: { name: 'Rhystic Study', scryfall_id: 'x', salt: 2.8, decks: 2 } };
    const salt = styleSalt(theirs, style([deck('c', { salt: 30 })], 'me'))!;
    expect(salt.theirs.label).toBe('Salty');
    expect(salt.mine?.label).toBe('Friendly');
    expect(salt.bands.map((b) => b.label)).toEqual(['Friendly', 'Mild', 'Salty']);
    expect(salt.bands[0].start).toBe(0);
    expect(salt.bands[2].end).toBe(1);
    expect(salt.bands[1].end).toBe(salt.bands[2].start);
    expect(salt.their.map((d) => [d.deckId, d.above])).toEqual([
      ['b', true],
      ['a', false],
    ]);
    expect(salt.their[1].place).toBeGreaterThan(salt.bands[2].start);
    expect(salt.their[0].art).toBe('art-b');
    expect(salt.mineLists[0]).toBeLessThan(salt.bands[1].start);
    expect(salt.pod).toHaveLength(3);
    expect(salt.saltiest).toEqual({ name: 'Rhystic Study', scryfall_id: 'x', decks: 2, of: 2 });
    expect(styleSalt(style([deck('x', { salt: null })]), null)).toBeNull();
  });
});
