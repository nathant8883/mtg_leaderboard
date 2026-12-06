import { describe, expect, it } from 'vitest';
import { identityColors } from '../src';

describe('identityColors', () => {
  it('orders a deck\'s colours W U B R G', () => {
    expect(identityColors(['R', 'W'])).toEqual(['W', 'R']);
    expect(identityColors(['G', 'U', 'B'])).toEqual(['U', 'B', 'G']);
    expect(identityColors(['G', 'R', 'B', 'U', 'W'])).toEqual(['W', 'U', 'B', 'R', 'G']);
    expect(identityColors(['U'])).toEqual(['U']);
    // The decks on the profile mock
    expect(identityColors(['U', 'R', 'W'])).toEqual(['W', 'U', 'R']);
    expect(identityColors(['B', 'U'])).toEqual(['U', 'B']);
  });

  it('gives a single C for a colourless deck', () => {
    expect(identityColors([])).toEqual(['C']);
    expect(identityColors(null)).toEqual(['C']);
    expect(identityColors(undefined)).toEqual(['C']);
    expect(identityColors(['C'])).toEqual(['C']);
    expect(identityColors('')).toEqual(['C']);
  });

  it('drops C once the deck has a colour', () => {
    expect(identityColors(['C', 'G'])).toEqual(['G']);
  });

  it('shows each colour once', () => {
    expect(identityColors(['R', 'R', 'W', 'R'])).toEqual(['W', 'R']);
  });

  it('reads a string of letters and ignores case and anything else', () => {
    expect(identityColors('RW')).toEqual(['W', 'R']);
    expect(identityColors('gub')).toEqual(['U', 'B', 'G']);
    expect(identityColors(['w', 'x', '', 'u'])).toEqual(['W', 'U']);
    expect(identityColors('{W}{U}')).toEqual(['W', 'U']);
  });

  it('does not change the list it was given', () => {
    const colors = ['R', 'W'];
    identityColors(colors);
    expect(colors).toEqual(['R', 'W']);
  });
});
