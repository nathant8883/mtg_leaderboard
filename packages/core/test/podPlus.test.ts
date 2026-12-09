import { describe, expect, it } from 'vitest';
import { podHasPlus } from '../src';

describe('podHasPlus', () => {
  it('is true for a pod on Plus', () => {
    expect(podHasPlus({ plus: true })).toBe(true);
  });

  it('is false for a pod that is not', () => {
    expect(podHasPlus({ plus: false })).toBe(false);
  });

  it('is false without a pod, or with one read before the field existed', () => {
    expect(podHasPlus(null)).toBe(false);
    expect(podHasPlus(undefined)).toBe(false);
    expect(podHasPlus({})).toBe(false);
    expect(podHasPlus({ plus: null })).toBe(false);
  });

  it('reads the API pod shapes as they are', () => {
    const summary = { id: 'p1', name: 'Friday Night', member_count: 4, is_admin: false, plus: true };
    expect(podHasPlus(summary)).toBe(true);
  });
});
