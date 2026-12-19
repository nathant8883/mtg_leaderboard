import { describe, expect, it } from 'vitest';

import { evenSides } from '@/ui/internal/sideInsets';

describe('evenSides', () => {
  it('gives both sides the larger inset', () => {
    expect(evenSides({ left: 0, right: 48 })).toEqual({ left: 48, right: 48 });
    expect(evenSides({ left: 30, right: 12 })).toEqual({ left: 30, right: 30 });
    expect(evenSides({ left: 0, right: 0 })).toEqual({ left: 0, right: 0 });
  });
});
