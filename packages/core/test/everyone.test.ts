import { describe, expect, it } from 'vitest';
import {
  everyoneBrackets,
  everyoneColourMix,
  everyoneColourRows,
  everyoneFigures,
  everyoneTiles,
  type EveryoneInput,
} from '../src';

const ANSWER: EveryoneInput = {
  average_minutes: 74,
  first_seat_win_rate: 27.4,
  average_table: 4.06,
  commanders: [
    { name: 'Yuriko, the Tiger’s Shadow', image_url: 'https://img/yuriko.jpg', colors: ['B', 'U'], win_rate: 29.2 },
    { name: 'Kenrith, the Returned King', image_url: null, colors: ['W', 'U', 'B', 'R', 'G'], win_rate: 24.5 },
    { name: 'Krenko, Mob Boss', image_url: 'https://img/krenko.jpg', colors: ['R'], win_rate: 31 },
    { name: 'Karn, Silver Golem', image_url: 'https://img/karn.jpg', colors: [], win_rate: 0 },
  ],
  colors: [
    { color: 'W', win_rate: 24.4, share: 16.2 },
    { color: 'U', win_rate: 28, share: 23.1 },
    { color: 'B', win_rate: null, share: 0 },
    { color: 'R', win_rate: 25.5, share: 20.4 },
    { color: 'G', win_rate: 14, share: 20.4 },
  ],
  brackets: [
    { bracket: 1, share: 0 },
    { bracket: 2, share: 17.4 },
    { bracket: 3, share: 43.5 },
    { bracket: 4, share: 30.4 },
    { bracket: 5, share: 8.7 },
  ],
};

describe('everyone figures', () => {
  it('gives the three figures', () => {
    expect(everyoneFigures(ANSWER)).toEqual([
      { key: 'length', value: '1h 14m', label: 'Average game' },
      { key: 'firstSeat', value: '27%', label: 'First seat wins' },
      { key: 'table', value: '4.1', label: 'Average table' },
    ]);
  });

  it('writes a game under an hour in minutes', () => {
    expect(everyoneFigures({ average_minutes: 48 })).toEqual([{ key: 'length', value: '48m', label: 'Average game' }]);
  });

  it('leaves out a figure with no value', () => {
    expect(everyoneFigures({ average_minutes: null, first_seat_win_rate: 0, average_table: null })).toEqual([
      { key: 'firstSeat', value: '0%', label: 'First seat wins' },
    ]);
    expect(everyoneFigures(null)).toEqual([]);
  });
});

describe('everyone most played', () => {
  it('ranks the commanders with their gems', () => {
    expect(everyoneTiles(ANSWER)).toEqual([
      { rank: 1, rarity: 'mythic', name: 'Yuriko, the Tiger’s Shadow', imageUrl: 'https://img/yuriko.jpg', colors: ['U', 'B'], percent: 29, winRate: '29%' },
      { rank: 2, rarity: 'rare', name: 'Kenrith, the Returned King', imageUrl: null, colors: ['W', 'U', 'B', 'R', 'G'], percent: 25, winRate: '25%' },
      { rank: 3, rarity: 'uncommon', name: 'Krenko, Mob Boss', imageUrl: 'https://img/krenko.jpg', colors: ['R'], percent: 31, winRate: '31%' },
      { rank: 4, rarity: 'common', name: 'Karn, Silver Golem', imageUrl: 'https://img/karn.jpg', colors: ['C'], percent: 0, winRate: '0%' },
    ]);
  });

  it('is empty with no commanders', () => {
    expect(everyoneTiles({})).toEqual([]);
  });
});

describe('everyone colours', () => {
  it('gives a win rate row per colour played, W U B R G, against the best', () => {
    expect(everyoneColourRows(ANSWER)).toEqual([
      { color: 'W', name: 'White', winRate: 24, winRateText: '24%', bar: 24.4 / 28 },
      { color: 'U', name: 'Blue', winRate: 28, winRateText: '28%', bar: 1 },
      { color: 'R', name: 'Red', winRate: 26, winRateText: '26%', bar: 25.5 / 28 },
      { color: 'G', name: 'Green', winRate: 14, winRateText: '14%', bar: 0.5 },
    ]);
  });

  it('keeps a colour that never won, with an empty bar', () => {
    const rows = everyoneColourRows({ colors: [{ color: 'W', win_rate: 0, share: 100 }] });
    expect(rows).toEqual([{ color: 'W', name: 'White', winRate: 0, winRateText: '0%', bar: 0 }]);
  });

  it('gives the mix largest first, colours level on share in W U B R G order', () => {
    expect(everyoneColourMix(ANSWER)).toEqual([
      { color: 'U', share: 23.1, percent: 23 },
      { color: 'R', share: 20.4, percent: 20 },
      { color: 'G', share: 20.4, percent: 20 },
      { color: 'W', share: 16.2, percent: 16 },
    ]);
    expect(everyoneColourMix(null)).toEqual([]);
  });
});

describe('everyone brackets', () => {
  it('gives five cells and lights the largest', () => {
    const cells = everyoneBrackets(ANSWER);
    expect(cells.map((c) => c.text)).toEqual(['0%', '17%', '44%', '30%', '9%']);
    expect(cells.map((c) => c.lit)).toEqual([false, false, true, false, false]);
    expect(cells[2].bar).toBe(1);
    expect(cells[1].bar).toBeCloseTo(17.4 / 43.5);
    expect(cells.map((c) => c.bracket)).toEqual([1, 2, 3, 4, 5]);
  });

  it('lights the lower bracket on a tie', () => {
    const cells = everyoneBrackets({ brackets: [{ bracket: 4, share: 50 }, { bracket: 2, share: 50 }] });
    expect(cells.map((c) => c.lit)).toEqual([false, true, false, false, false]);
  });

  it('lights none when no deck has a bracket', () => {
    const cells = everyoneBrackets({ brackets: [1, 2, 3, 4, 5].map((bracket) => ({ bracket, share: 0 })) });
    expect(cells).toEqual([1, 2, 3, 4, 5].map((bracket) => ({ bracket, percent: 0, text: '0%', bar: 0, lit: false })));
    expect(everyoneBrackets(undefined)).toHaveLength(5);
  });
});

describe('everyone input', () => {
  it('takes the API answer as it comes', () => {
    const answer: EveryoneInput = {
      average_minutes: 50,
      first_seat_win_rate: null,
      average_table: 3.5,
      commanders: [],
      colors: [{ color: 'G', win_rate: 25, share: 100 }],
      brackets: [{ bracket: 3, share: 100 }],
    };
    expect(everyoneFigures(answer).map((f) => f.value)).toEqual(['50m', '3.5']);
  });
});
