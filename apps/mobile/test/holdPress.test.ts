import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createHoldPress, type PressSignal } from '@/features/tracker/game/holdPress';

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

function button(holdDelay = 500, repeatInterval = 500) {
  const steps: boolean[] = [];
  const active: boolean[] = [];
  const press = createHoldPress({
    onStep: (isHold) => steps.push(isHold),
    onActive: (value) => active.push(value),
    holdDelay: () => holdDelay,
    repeatInterval: () => repeatInterval,
  });
  return { press, steps, active };
}

describe('hold press', () => {
  it('steps once on the release of a tap', () => {
    const { press, steps, active } = button();
    press.signal('down');
    expect(steps).toEqual([]);
    expect(press.pressed).toBe(true);
    vi.advanceTimersByTime(60);
    press.signal('up');
    expect(steps).toEqual([false]);
    expect(active).toEqual([true, false]);
    expect(press.pressed).toBe(false);
  });

  it('steps after the hold delay and on every repeat, and not again on release', () => {
    const { press, steps } = button(500, 200);
    press.signal('down');
    vi.advanceTimersByTime(499);
    expect(steps).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(steps).toEqual([true]);
    vi.advanceTimersByTime(600);
    expect(steps).toEqual([true, true, true, true]);
    press.signal('up');
    expect(steps).toEqual([true, true, true, true]);
    vi.advanceTimersByTime(5000);
    expect(steps).toEqual([true, true, true, true]);
  });

  it('ends without a step on a cancel, and stops repeating', () => {
    const { press, steps, active } = button(500, 200);
    press.signal('down');
    vi.advanceTimersByTime(100);
    press.signal('cancel');
    vi.advanceTimersByTime(5000);
    expect(steps).toEqual([]);
    expect(active).toEqual([true, false]);

    press.signal('down');
    vi.advanceTimersByTime(700);
    press.signal('cancel');
    vi.advanceTimersByTime(5000);
    expect(steps).toEqual([true, true]);
  });

  it('ignores a cancel or an up with no press, and a second down during a press', () => {
    const { press, steps, active } = button();
    press.signal('cancel');
    press.signal('up');
    expect(steps).toEqual([]);
    expect(active).toEqual([]);
    press.signal('down');
    press.signal('down');
    press.signal('up');
    press.signal('up');
    expect(steps).toEqual([false]);
  });

  it('reads the delays press by press', () => {
    let holdDelay = 500;
    const steps: boolean[] = [];
    const press = createHoldPress({
      onStep: (isHold) => steps.push(isHold),
      onActive: () => {},
      holdDelay: () => holdDelay,
      repeatInterval: () => 500,
    });
    press.signal('down');
    vi.advanceTimersByTime(300);
    press.signal('up');
    holdDelay = 200;
    press.signal('down');
    vi.advanceTimersByTime(300);
    press.signal('up');
    expect(steps).toEqual([false, true]);
  });
});

/**
 * react-native-gesture-handler 3.3's manual gesture as Android runs it
 * (core/GestureHandler.kt, GestureHandlerOrchestrator.kt), on its own thread:
 *
 * - The first touch begins it. It does not finish when the last finger lifts.
 * - A touch on a gesture that has begun is added to it.
 * - Failing it while a finger is down cancels that touch, then finalizes.
 * - A finished gesture hears nothing more of the touches it had; it starts
 *   afresh with the next touch down.
 *
 * HoldButton's touch callbacks run on that thread: each passes its touch on to
 * the JS thread, where it arrives `toJS` ms later, and the release then fails
 * the gesture on the spot.
 *
 * `failFrom: 'js'` is the button as it was: the release failed the gesture
 * from the JS thread, which lands `toUI` ms after it is asked. It is here to
 * show what that loses.
 *
 * `configure(ms)` is the library sending the gesture its config again
 * (react/RNGestureHandlerModule.kt, setGestureHandlerConfig): on the JS
 * thread it clears the config and fills it in, and until that is done the
 * gesture does not report touches. A touch that lands meanwhile still begins
 * the gesture, but is never heard of, and neither is its release.
 */
interface Threads {
  toJS: number;
  toUI: number;
  failFrom?: 'touch' | 'js';
}

function manualGesture(deliver: (signal: PressSignal) => void, { toJS, toUI, failFrom = 'touch' }: Threads) {
  let state: 'idle' | 'began' | 'finished' = 'idle';
  let touches = 0;
  let configuring = false;
  const report = (signal: PressSignal) =>
    setTimeout(() => {
      deliver(signal);
      if (signal === 'up' && failFrom === 'js') setTimeout(fail, toUI);
    }, toJS);

  const fail = () => {
    if (state !== 'began') return;
    if (touches > 0) {
      touches = 0;
      report('cancel'); // onTouchesCancel
    }
    state = 'finished';
    report('cancel'); // onFinalize
  };

  return {
    touchDown() {
      if (state === 'finished') state = 'idle';
      state = 'began';
      if (configuring) return;
      touches += 1;
      report('down');
    },
    configure(ms: number) {
      configuring = true;
      setTimeout(() => {
        configuring = false;
      }, ms);
    },
    touchUp() {
      if (state !== 'began' || touches === 0) return;
      touches -= 1;
      report('up');
      if (failFrom === 'touch') fail();
    },
  };
}

/** A finger tapping `count` times, each press `pressMs` long, one every `everyMs` */
function tap(gesture: { touchDown: () => void; touchUp: () => void }, count: number, everyMs: number, pressMs: number) {
  for (let i = 0; i < count; i += 1) {
    setTimeout(() => gesture.touchDown(), i * everyMs);
    setTimeout(() => gesture.touchUp(), i * everyMs + pressMs);
  }
}

/**
 * A button on a seat. With `configOnDraw`, each change of the pressed look draws the button
 * with a new config, as it did: the draw lands `after` ms later and the gesture takes `takes`
 * ms to be configured again.
 */
function seat(threads: Threads, configOnDraw?: { after: number; takes: number }) {
  const steps: boolean[] = [];
  const press = createHoldPress({
    onStep: (isHold) => steps.push(isHold),
    onActive: () => {
      if (configOnDraw) setTimeout(() => gesture.configure(configOnDraw.takes), configOnDraw.after);
    },
    holdDelay: () => 500,
    repeatInterval: () => 500,
  });
  const gesture = manualGesture((signal) => press.signal(signal), threads);
  return { gesture, steps };
}

describe('hold press on a manual gesture', () => {
  it.each([
    { everyMs: 100, pressMs: 20 },
    { everyMs: 55, pressMs: 20 },
    { everyMs: 30, pressMs: 10 },
    { everyMs: 60, pressMs: 59 },
  ])('counts every tap of 20 that are $everyMs ms apart', ({ everyMs, pressMs }) => {
    const { gesture, steps } = seat({ toJS: 25, toUI: 25 });
    tap(gesture, 20, everyMs, pressMs);
    vi.runAllTimers();
    expect(steps).toEqual(Array(20).fill(false));
  });

  it('counts every tap on two seats tapped at once', () => {
    const one = seat({ toJS: 25, toUI: 25 });
    const two = seat({ toJS: 25, toUI: 25 });
    tap(one.gesture, 20, 30, 10);
    setTimeout(() => tap(two.gesture, 20, 30, 10), 7);
    vi.runAllTimers();
    expect(one.steps).toHaveLength(20);
    expect(two.steps).toHaveLength(20);
  });

  it('counts every tap when the JS thread is slow to hear of them', () => {
    const { gesture, steps } = seat({ toJS: 400, toUI: 400 });
    tap(gesture, 30, 60, 45);
    vi.runAllTimers();
    expect(steps).toEqual(Array(30).fill(false));
  });

  it('loses quick taps when the release fails the gesture from the JS thread', () => {
    const { gesture, steps } = seat({ toJS: 25, toUI: 25, failFrom: 'js' });
    tap(gesture, 20, 55, 20);
    vi.runAllTimers();
    expect(steps.length).toBeLessThan(20);

    const slow = seat({ toJS: 25, toUI: 25, failFrom: 'js' });
    tap(slow.gesture, 20, 100, 20);
    vi.runAllTimers();
    expect(slow.steps).toHaveLength(20);
  });

  it('loses quick taps when every change of the pressed look sends the gesture its config again', () => {
    const { gesture, steps } = seat({ toJS: 5, toUI: 5 }, { after: 8, takes: 2 });
    tap(gesture, 60, 15, 5);
    vi.runAllTimers();
    expect(steps.length).toBeLessThan(60);
  });

  it('counts every tap of 60 that are 15 ms apart when the config stays as it is', () => {
    const { gesture, steps } = seat({ toJS: 5, toUI: 5 });
    tap(gesture, 60, 15, 5);
    vi.runAllTimers();
    expect(steps).toEqual(Array(60).fill(false));
  });

  it('still holds and repeats after a burst of taps', () => {
    const { gesture, steps } = seat({ toJS: 25, toUI: 25 });
    tap(gesture, 5, 55, 20);
    setTimeout(() => gesture.touchDown(), 1000);
    setTimeout(() => gesture.touchUp(), 2700);
    vi.runAllTimers();
    expect(steps).toEqual([false, false, false, false, false, true, true, true]);
  });
});
