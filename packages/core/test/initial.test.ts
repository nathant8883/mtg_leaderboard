import { describe, expect, it } from 'vitest';
import { NO_INITIAL, initial } from '../src';

describe('initial', () => {
  it('is the first letter, upper case', () => {
    expect(initial('Jess')).toBe('J');
    expect(initial('nathan')).toBe('N');
    expect(initial('x')).toBe('X');
    expect(initial('Player 1')).toBe('P');
    expect(initial("O'Brien")).toBe('O');
    expect(initial('d20')).toBe('D');
  });

  it('gives "?" when there is no name', () => {
    expect(NO_INITIAL).toBe('?');
    expect(initial('')).toBe('?');
    expect(initial('   ')).toBe('?');
    expect(initial('\t\n')).toBe('?');
    expect(initial(null)).toBe('?');
    expect(initial(undefined)).toBe('?');
  });

  it('skips leading spaces, brackets, quotes and other punctuation', () => {
    expect(initial('  owen')).toBe('O');
    expect(initial('\tpriya\n')).toBe('P');
    expect(initial('(Owen)')).toBe('O');
    expect(initial('"Theo"')).toBe('T');
    expect(initial('@jess')).toBe('J');
    expect(initial('_under')).toBe('U');
    expect(initial('-Dash')).toBe('D');
    expect(initial('¿Qué?')).toBe('Q');
    expect(initial('¡Hola!')).toBe('H');
    expect(initial('「太郎」')).toBe('太');
    // Zero-width space and a byte-order mark
    expect(initial('​Zed')).toBe('Z');
    expect(initial('﻿Bom')).toBe('B');
  });

  it('takes a digit when the name starts with one', () => {
    expect(initial('42')).toBe('4');
    expect(initial('4ever')).toBe('4');
    expect(initial('#1 Dad')).toBe('1');
  });

  it('falls back to the first character when the name is only punctuation', () => {
    expect(initial('...')).toBe('.');
    expect(initial('---')).toBe('-');
    expect(initial('!!!')).toBe('!');
  });

  it('upper-cases accented and non-Latin letters that have a capital', () => {
    expect(initial('éric')).toBe('É');
    expect(initial('ñandú')).toBe('Ñ');
    expect(initial('øyvind')).toBe('Ø');
    expect(initial('дмитрий')).toBe('Д');
    expect(initial('Дмитрий')).toBe('Д');
    expect(initial('ελένη')).toBe('Ε');
    expect(initial('ılker')).toBe('I');
    expect(initial('İbrahim')).toBe('İ');
  });

  it('joins a letter typed as letter plus accent before taking it', () => {
    expect(initial('éric')).toBe('É');
    expect(initial('ñandu')).toBe('Ñ');
  });

  it('never grows to two letters', () => {
    // "ß" upper-cases to "SS" and "ﬁ" to "FI"
    expect(initial('ßen')).toBe('ß');
    expect(initial('ﬁona')).toBe('ﬁ');
  });

  it('leaves scripts without capitals as written', () => {
    expect(initial('太郎')).toBe('太');
    expect(initial('さくら')).toBe('さ');
    expect(initial('김민준')).toBe('김');
    expect(initial('محمد')).toBe('م');
    expect(initial('אבי')).toBe('א');
    expect(initial('अमित')).toBe('अ');
    // Georgian has capitals in Unicode that are not used for names
    expect(initial('ნინო')).toBe('ნ');
  });

  it('keeps an emoji whole', () => {
    expect(initial('😀')).toBe('😀');
    expect(initial('🔥Jess')).toBe('🔥');
    expect(initial('🔥 Jess')).toBe('🔥');
    // Skin tone
    expect(initial('👍🏽 Sam')).toBe('👍🏽');
    // Joined family and joined flag
    expect(initial('👨‍👩‍👧 Fam')).toBe('👨‍👩‍👧');
    expect(initial('🏳️‍🌈 Pride')).toBe('🏳️‍🌈');
    expect(initial('🧙‍♂️')).toBe('🧙‍♂️');
    // Flag pair
    expect(initial('🇺🇸 Sam')).toBe('🇺🇸');
    // Variation selector and keycap
    expect(initial('❤️ Love')).toBe('❤️');
    expect(initial('1️⃣ One')).toBe('1️⃣');
    // A symbol outside the basic plane is one character, not half of one
    expect(initial('𝓙ess')).toBe('𝓙');
    expect(initial('★ Star')).toBe('★');
  });

  it('always returns one whole character', () => {
    const names = ['Jess', ' owen', '(x)', 'éric', '太郎', '🔥Jess', '👨‍👩‍👧 Fam', '🇺🇸', '...', '', '𝓙ess'];
    for (const name of names) {
      const result = initial(name);
      expect(result.length).toBeGreaterThan(0);
      // No lone surrogate halves
      expect(result).toBe(Array.from(result).join(''));
      expect(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/.test(result)).toBe(false);
    }
  });
});
