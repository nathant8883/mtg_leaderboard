import { describe, expect, it } from 'vitest';

import {
  colourWords,
  styleBrackets,
  styleColours,
  styleIdentity,
  stylePower,
  styleConstruction,
  styleLinePlace,
  styleLines,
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
  it('places a value on a line from the pod\'s lowest list to its highest', () => {
    expect(styleLinePlace(0.05, pod.speed)).toBe(0);
    expect(styleLinePlace(0.45, pod.speed)).toBe(1);
    expect(styleLinePlace(0.25, pod.speed)).toBeCloseTo(0.5);
    expect(styleLinePlace(0.9, pod.speed)).toBe(1);
    expect(styleLinePlace(0.3, { mean: 0.3, sd: 0, min: 0.3, max: 0.3 })).toBe(0.5);
  });

  it('draws their dot, the viewer\'s on someone else\'s page, and the pod\'s average', () => {
    const theirs = style([deck('a', { speed: 0.45 }), deck('b', { speed: 0.25 })], 'jess');
    const mine = style([deck('c', { speed: 0.05, interaction: 0.9 })], 'me');
    const [speed, interaction] = styleLines(theirs, mine);
    expect(speed).toMatchObject({ key: 'speed', label: 'Speed', low: 'Slow', high: 'Fast', mine: 0, pod: 0.5 });
    expect(speed.theirs).toBeCloseTo(0.75);
    expect(interaction).toMatchObject({ label: 'Interaction', low: 'Light', high: 'Heavy', mine: 1 });
    expect(styleLines(mine, mine).every((line) => line.mine == null)).toBe(true);
    expect(styleLines(style([]), null)).toEqual([]);
    expect(styleLines({ ...style([deck('a')]), pod: null }, null)).toEqual([]);
  });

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

  it('gives their average list score and its range against the pod, with the viewer\'s on someone else\'s page', () => {
    const theirs = style([deck('a', { list: 4 }), deck('b', { list: 6.5 })], 'jess');
    const mine = style([deck('c', { list: 6 })], 'me');
    expect(stylePower(theirs, mine)).toEqual({ theirs: 5.25, mine: 6, pod: 5, low: 4, high: 6.5 });
    expect(stylePower(mine, mine)?.mine).toBeNull();
    expect(stylePower(style([]), null)).toBeNull();
  });

  it('gives each Construction count per list against the pod, faint where nobody has any', () => {
    const theirs = style([deck('a', { counts: counts({ interaction: 20, combo_odds: 0.18 }) }), deck('b', { counts: counts({ interaction: 10, combo_odds: null }) })], 'jess');
    const mine = style([deck('c', { counts: counts({ interaction: 5 }) })], 'me');
    const rows = styleConstruction(theirs, mine);
    expect(rows.map((r) => r.label)).toEqual([
      'Game Changers', 'Combos', 'Combo by turn 6', 'Fast mana', 'Tutors', 'Interaction', 'Free interaction', 'Card draw', 'Cheap ramp', 'Curve',
    ]);
    const interaction = rows.find((r) => r.key === 'interaction')!;
    expect(interaction).toMatchObject({ theirs: '15.0', mine: '5.0', pod: '10.0', minePlace: 0 });
    expect(interaction.theirsPlace).toBeCloseTo(10 / 15);
    expect(interaction.podPlace).toBeCloseTo(5 / 15);
    expect(rows.find((r) => r.key === 'combo_odds')).toMatchObject({ theirs: '18%', pod: '4%' });
    expect(rows.find((r) => r.key === 'fast_mana')?.dim).toBe(true);
    expect(rows.find((r) => r.key === 'tutors')?.dim).toBe(false);
    expect(styleConstruction(mine, mine).every((r) => r.mine == null)).toBe(true);
    expect(styleConstruction(style([]), null)).toEqual([]);
  });
});
