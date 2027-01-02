import { describe, expect, it, vi } from 'vitest';

import { redirectSystemPath } from '@/app/+native-intent';
import { createHeldCode, joinRefusal } from '@/features/join/heldCode';

function store() {
  const kept = new Map<string, string>();
  return {
    getItemSync: (key: string) => kept.get(key) ?? null,
    setItemSync: (key: string, value: string) => void kept.set(key, value),
    removeItemSync: (key: string) => kept.delete(key),
  };
}

describe('the code of a join link', () => {
  it('is still there when the app starts again, until it is used', () => {
    const device = store();
    createHeldCode(device).keep('KTR-492');
    const next = createHeldCode(device);
    expect(next.get()).toBe('KTR-492');
    next.clear('KTR-492');
    expect(createHeldCode(device).get()).toBeNull();
  });

  it('leaves a link opened since alone', () => {
    const held = createHeldCode(store());
    held.keep('KTR-492');
    held.keep('ABC-123');
    held.clear('KTR-492');
    expect(held.get()).toBe('ABC-123');
  });

  it('tells of the same link opened again', () => {
    const held = createHeldCode(store());
    const listener = vi.fn();
    held.subscribe(listener);
    held.keep('KTR-492');
    const before = held.opened();
    held.keep('KTR-492');
    expect(listener).toHaveBeenCalledTimes(2);
    expect(held.opened()).not.toBe(before);
  });

  it('says so when no pod has it, and otherwise gives the reason', () => {
    expect(joinRefusal(404, 'Pod not found')).toBe('No pod has this code');
    expect(joinRefusal(422, 'too short')).toBe('No pod has this code');
    expect(joinRefusal(500, "Couldn't join")).toBe("Couldn't join");
  });
});

describe('addresses from outside the app', () => {
  it('opens Settings for a pod back from Discord when the app was closed', () => {
    expect(redirectSystemPath({ path: 'podpal://pod/abc?discord=connected', initial: true })).toBe('/pod/abc?tab=settings&discord=connected');
    expect(redirectSystemPath({ path: 'podpal://pod/abc?discord=connected', initial: false })).toBeNull();
  });

  it('leaves a join link as it is', () => {
    expect(redirectSystemPath({ path: 'https://podpal.app/join/KTR-492', initial: true })).toBe('https://podpal.app/join/KTR-492');
  });
});
