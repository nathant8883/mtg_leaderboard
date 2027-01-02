import { describe, expect, it } from 'vitest';
import { joinLink, qrModules, qrPath } from '../src';

/** https://podpal.app/join/KTR-492, version 2, level L: read back by a scanner, its error correction checked. */
const KTR = [
  '#######.#...##....#######',
  '#.....#.#.........#.....#',
  '#.###.#..#.#.####.#.###.#',
  '#.###.#..#..##..#.#.###.#',
  '#.###.#.##..#.#...#.###.#',
  '#.....#.##..###.#.#.....#',
  '#######.#.#.#.#.#.#######',
  '........#...#.#..........',
  '###..##.###.#..######..##',
  '#.##.....#.#.#.##.##.#.##',
  '..#..####..##.###..####.#',
  '#.#..#.#.#.#...####..#...',
  '#######.##.#....#.#.....#',
  '.#.#.#.###..##.#..##...##',
  '###...###.###..##.#..##.#',
  '...###......#.#.#..###...',
  '###...##...#....#####..#.',
  '........#.#.##..#...#...#',
  '#######..#.#.##.#.#.#...#',
  '#.....#.####..###...#..##',
  '#.###.#..##.#..######....',
  '#.###.#..#..##.#.#..#.##.',
  '#.###.#.####...##..###.##',
  '#.....#.#.###...#..##....',
  '#######.##..#.#.###..#..#',
];

const draw = (text: string) => qrModules(text).map((row) => row.map((on) => (on ? '#' : '.')).join(''));

describe('qr', () => {
  it('draws the join link as it was checked', () => {
    expect(draw(joinLink('https://podpal.app', 'KTR-492'))).toEqual(KTR);
  });

  it('takes the smallest version that fits', () => {
    const side = (length: number) => qrModules('a'.repeat(length)).length;
    expect([17, 18, 32, 33, 53, 54, 230, 231, 271].map(side)).toEqual([21, 25, 25, 29, 29, 33, 53, 57, 57]);
    expect(() => qrModules('a'.repeat(272))).toThrow(RangeError);
  });

  it('keeps four clear modules on every side', () => {
    const { side, d } = qrPath('https://podpal.app/join/KTR-492');
    expect(side).toBe(33);
    const marks = [...d.matchAll(/M(\d+) (\d+)h(\d+)v1h-\d+z/g)].map((m) => m.slice(1).map(Number));
    expect(Math.min(...marks.map(([x]) => x!))).toBe(4);
    expect(Math.min(...marks.map(([, y]) => y!))).toBe(4);
    expect(Math.max(...marks.map(([x, , w]) => x! + w!))).toBe(29);
    expect(Math.max(...marks.map(([, y]) => y!))).toBe(28);
  });
});
