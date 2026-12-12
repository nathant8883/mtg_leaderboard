import { describe, expect, it } from 'vitest';

import {
  colourWords,
  styleBrackets,
  styleColours,
  styleIdentity,
  shapeReach,
  SHAPE_RING,
  styleColourRing,
  styleShape,
  styleStandouts,
  styleRead,
  styleSpeedWord,
  styleStrategies,
  type PlayerStyle,
  type StyleCounts,
  type StyleDeck,
} from '../src';

const deck = (id: string, over: Partial<StyleDeck> = {}): StyleDeck => ({
  deck_id: id, deck_name: id, speed: 0.25, interaction: 0.5, strategy: 'midrange', colors: ['U', 'B'], bracket: 3, list: 5, counts: counts(), ...over,
});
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

  it('writes colours as words and names the most common identity', () => {
    expect(colourWords(['B', 'U'])).toBe('Blue-black');
    expect(colourWords(['G'])).toBe('Mono-green');
    expect(colourWords([])).toBe('Colourless');
    expect(colourWords(['W', 'U', 'B', 'R', 'G'])).toBe('Five-colour');
    expect(colourWords(['G', 'W', 'B'])).toBe('White-black-green');
    const decks = [deck('a'), deck('b', { colors: ['B', 'U'] }), deck('c', { colors: ['W'] }), deck('d', { colors: [] })];
    expect(styleIdentity(decks)).toEqual({ colors: ['U', 'B'], name: 'Dimir', count: 2, of: 4 });
    expect(styleIdentity([deck('a', { colors: ['W', 'B'] }), deck('b', { colors: ['G'] })])?.name).toBe('Mono-Green');
    expect(styleIdentity([])).toBeNull();
    expect(styleColours(decks)).toEqual([{ color: 'W', count: 1 }, { color: 'U', count: 2 }, { color: 'B', count: 2 }, { color: 'R', count: 0 }, { color: 'G', count: 0 }]);
  });

  it('reads the title from Speed and the main strategy, with colours and brackets under it', () => {
    expect(styleRead(style([deck('a', { speed: 0.4, strategy: 'combo', bracket: 4 }), deck('b', { speed: 0.4, strategy: 'combo' })]))).toEqual({
      title: 'Fast combo',
      sub: 'Blue-black · Bracket 3–4',
    });
    expect(styleRead(style([deck('a', { bracket: null })]))).toEqual({ title: 'Midrange', sub: 'Blue-black' });
    expect(styleRead(style([]))).toBeNull();
    expect(styleBrackets([deck('a'), deck('b')])).toBe('Bracket 3');
    expect(styleBrackets([deck('a', { bracket: null })])).toBeNull();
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
});
