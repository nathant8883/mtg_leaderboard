import { describe, expect, it } from 'vitest';

import { codeCursor, codeInputChange } from '@/ui/internal/code';

describe('codeInputChange', () => {
  it('keeps capitals and digits', () => {
    expect(codeInputChange('', 'k', 6)).toBe('K');
    expect(codeInputChange('K', 'K7', 6)).toBe('K7');
    expect(codeInputChange('K7', 'K7-', 6)).toBe('K7');
    expect(codeInputChange('K7', 'K7 q', 6)).toBe('K7Q');
  });

  it('takes the last character off on backspace', () => {
    expect(codeInputChange('K7Q', 'K7', 6)).toBe('K7');
    expect(codeInputChange('K', '', 6)).toBe('');
  });

  it('takes a pasted code as written, hyphen or not', () => {
    expect(codeInputChange('', 'ktr-492', 6)).toBe('KTR492');
    expect(codeInputChange('', ' KTR492 ', 6)).toBe('KTR492');
  });

  it('stops at the last box', () => {
    expect(codeInputChange('KTR492', 'KTR4925', 6)).toBe('KTR492');
    expect(codeInputChange('', 'KTR4925', 6)).toBe('KTR492');
  });

  it('finishes a code from a paste of its rest', () => {
    expect(codeInputChange('KT', 'KTR492', 6)).toBe('KTR492');
  });

  it('lets a whole code pasted over another replace it', () => {
    expect(codeInputChange('KTR492', 'KTR492ABC-123', 6)).toBe('ABC123');
    expect(codeInputChange('KT', 'KTABC-123', 6)).toBe('ABC123');
  });
});

describe('codeCursor', () => {
  it('is the next box to fill, and the last box once all are', () => {
    expect(codeCursor('', 6)).toBe(0);
    expect(codeCursor('K7Q', 6)).toBe(3);
    expect(codeCursor('KTR492', 6)).toBe(5);
  });
});
