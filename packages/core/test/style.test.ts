import { describe, expect, it } from 'vitest';

import {
  colourWords,
  styleBrackets,
  styleColours,
  styleIdentity,
  styleLinePlace,
  styleLines,
  styleRead,
  styleSpeedWord,
  styleStrategies,
  type PlayerStyle,
  type StyleDeck,
} from '../src';

const deck = (id: string, over: Partial<StyleDeck> = {}): StyleDeck => ({
  deck_id: id, deck_name: id, speed: 0.25, interaction: 0.5, strategy: 'midrange', colors: ['U', 'B'], bracket: 3, ...over,
});
const pod = { decks: 20, speed: { mean: 0.25, sd: 0.1, min: 0.05, max: 0.45 }, interaction: { mean: 0.5, sd: 0.2, min: 0.1, max: 0.9 } };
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
});
