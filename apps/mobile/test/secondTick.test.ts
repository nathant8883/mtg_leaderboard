import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { subscribeSecondTick } from '@/features/tracker/game/secondTick';

describe('the live game seconds tick', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('ticks every listener once a second on one timer', () => {
    const first = vi.fn();
    const second = vi.fn();
    const offFirst = subscribeSecondTick(first);
    vi.advanceTimersByTime(500);
    const offSecond = subscribeSecondTick(second);
    vi.advanceTimersByTime(500);
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(1);
    offFirst();
    offSecond();
  });

  it('stops its timer once nobody listens', () => {
    const listener = vi.fn();
    const off = subscribeSecondTick(listener);
    off();
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(3000);
    expect(listener).not.toHaveBeenCalled();
  });
});
