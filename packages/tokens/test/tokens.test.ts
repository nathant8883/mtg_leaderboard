import { describe, expect, it } from 'vitest';

import {
  dayColors,
  fontFiles,
  iconGrid,
  iconNames,
  icons,
  manaKey,
  manaSymbols,
  nightColors,
  tierRarity,
  type,
} from '../src';

describe('colours', () => {
  it('night and day define the same names', () => {
    expect(Object.keys(dayColors)).toEqual(Object.keys(nightColors));
  });

  it('mana and tier maps point at colours that exist', () => {
    for (const key of [...Object.values(manaKey), ...Object.values(tierRarity)]) expect(nightColors).toHaveProperty(key);
  });
});

describe('fonts', () => {
  it('names each file after its key, so every platform resolves the same fontFamily', () => {
    for (const [family, file] of Object.entries(fontFiles)) expect(file).toBe(`${family}.ttf`);
  });

  it('gives every text style a font that ships', () => {
    for (const style of Object.values(type)) expect(fontFiles).toHaveProperty(style.fontFamily);
  });
});

describe('icons', () => {
  it('has the whole set', () => {
    expect(iconNames).toHaveLength(50);
    for (const name of ['home', 'stats', 'd20', 'events', 'profile', 'crown', 'skull', 'google', 'arrow', 'star', 'globe'] as const) expect(icons[name].length).toBeGreaterThan(0);
  });

  it('is made of path, circle and rect nodes inside the grid', () => {
    for (const name of iconNames) {
      for (const [tag, attrs] of icons[name]) {
        expect(['path', 'circle', 'rect']).toContain(tag);
        if (tag === 'path') expect(typeof attrs.d).toBe('string');
        for (const key of ['cx', 'cy', 'x', 'y'] as const) {
          if (key in attrs) {
            expect(attrs[key]).toBeGreaterThanOrEqual(0);
            expect(attrs[key]).toBeLessThanOrEqual(iconGrid);
          }
        }
      }
    }
  });

  it('keeps the fill of filled dots and strokes the rest from the root', () => {
    const dots = icons.dice.filter(([tag]) => tag === 'circle');
    expect(dots).toHaveLength(3);
    for (const [, attrs] of dots) expect(attrs).toMatchObject({ fill: 'currentColor', stroke: 'none' });
    expect(icons.home.every(([, attrs]) => !('fill' in attrs) && !('stroke' in attrs))).toBe(true);
  });
});

describe('mana symbols', () => {
  it('has a filled disc and a glyph for each colour', () => {
    for (const letter of Object.keys(manaKey) as (keyof typeof manaKey)[]) {
      expect(manaSymbols[letter]).toHaveLength(2);
      for (const [, attrs] of manaSymbols[letter]) expect(typeof attrs.fill).toBe('string');
    }
  });
});
