import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createHolds, HOLD_MS } from '@/features/admin/holds';

function setup() {
  const undos = new Map<string, () => void>();
  const deps = {
    show: vi.fn((id: string, _message: string, _ms: number, onUndo: () => void) => void undos.set(id, onUndo)),
    dismiss: vi.fn(),
    reload: vi.fn(async () => undefined),
    refused: vi.fn(),
  };
  return { deps, holds: createHolds(deps), undo: (key: string) => undos.get(`held-${key}`)?.() };
}

const hold = (run: () => Promise<unknown>, more = {}) => ({ keys: ['myPod:1', 'current:1'], message: 'Left Pod', failed: "Couldn't leave the pod", run, ...more });

describe('things taken away with an Undo', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('hides at once, asks the server when the toast goes, and shows nothing old meanwhile', async () => {
    const { deps, holds } = setup();
    const run = vi.fn(async () => undefined);
    const after = vi.fn(async () => undefined);
    holds.hold(hold(run, { after }));
    expect([...holds.hidden()]).toEqual(['myPod:1', 'current:1']);
    await vi.advanceTimersByTimeAsync(HOLD_MS - 1);
    expect(run).not.toHaveBeenCalled();
    deps.reload.mockImplementation(async () => void expect(holds.hidden().has('myPod:1')).toBe(true));
    await vi.advanceTimersByTimeAsync(1);
    expect(run).toHaveBeenCalledOnce();
    expect(after).toHaveBeenCalledOnce();
    expect(deps.reload).toHaveBeenCalledOnce();
    expect(holds.hidden().size).toBe(0);
  });

  it('Undo brings it back and sends nothing', async () => {
    const { holds, undo } = setup();
    const run = vi.fn(async () => undefined);
    const back = vi.fn();
    holds.hold(hold(run, { undo: back }));
    undo('myPod:1');
    await vi.advanceTimersByTimeAsync(HOLD_MS * 2);
    expect(run).not.toHaveBeenCalled();
    expect(back).toHaveBeenCalledOnce();
    expect(holds.hidden().size).toBe(0);
  });

  it('puts it back and says why when the server refuses', async () => {
    const { deps, holds } = setup();
    const back = vi.fn();
    holds.hold(hold(() => Promise.reject(new Error('last admin')), { undo: back }));
    await vi.advanceTimersByTimeAsync(HOLD_MS);
    expect(deps.refused).toHaveBeenCalledWith(new Error('last admin'), "Couldn't leave the pod");
    expect(back).toHaveBeenCalledOnce();
    expect(holds.hidden().size).toBe(0);
  });

  it('sends all of them, once, when the app goes away', async () => {
    const { deps, holds, undo } = setup();
    const first = vi.fn(async () => undefined);
    const second = vi.fn(async () => undefined);
    holds.hold(hold(first));
    holds.hold(hold(second, { keys: ['deck:2'] }));
    const sent = holds.sendAll();
    // Too late now
    undo('myPod:1');
    await sent;
    await vi.advanceTimersByTimeAsync(HOLD_MS * 2);
    expect(first).toHaveBeenCalledOnce();
    expect(second).toHaveBeenCalledOnce();
    expect(deps.dismiss).toHaveBeenCalledTimes(2);
  });
});
