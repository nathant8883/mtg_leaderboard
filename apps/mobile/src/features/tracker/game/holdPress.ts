/**
 * The press behind a press-and-hold button, as pure code (no React, no gesture
 * library): fed what the touch did, it says when to step.
 *
 * - A tap steps once, on release.
 * - A hold steps after `holdDelay` and every `repeatInterval` after that, and
 *   then does not step again on release. Tap or hold is decided only by whether
 *   the hold fired.
 * - A cancel ends the press without a step.
 *
 * It only listens. Finishing the gesture that carried the touch is the
 * gesture's own business (see HoldButton): asked for from here it would land
 * late, on whichever press was under the finger by then.
 */

export type PressSignal = 'down' | 'up' | 'cancel';

export interface HoldPressOptions {
  /** `isHold` is false for a tap, true for each hold-repeat step */
  onStep: (isHold: boolean) => void;
  /** Whether a press is in progress, for the pressed look */
  onActive: (active: boolean) => void;
  /** Read at the start of each press */
  holdDelay: () => number;
  /** Read when a hold starts repeating */
  repeatInterval: () => number;
}

export interface HoldPress {
  signal: (signal: PressSignal) => void;
  /** True between a down and the up or cancel that ends it */
  readonly pressed: boolean;
}

interface Press {
  didHold: boolean;
  holdTimer: ReturnType<typeof setTimeout>;
  repeatTimer: ReturnType<typeof setInterval> | null;
}

export function createHoldPress(options: HoldPressOptions): HoldPress {
  let press: Press | null = null;

  const end = (fireTap: boolean) => {
    const current = press;
    if (!current) return;
    clearTimeout(current.holdTimer);
    if (current.repeatTimer !== null) clearInterval(current.repeatTimer);
    press = null;
    options.onActive(false);
    if (fireTap && !current.didHold) options.onStep(false);
  };

  const begin = () => {
    if (press) return;
    const next: Press = {
      didHold: false,
      repeatTimer: null,
      holdTimer: setTimeout(() => {
        next.didHold = true;
        options.onStep(true);
        next.repeatTimer = setInterval(() => options.onStep(true), options.repeatInterval());
      }, options.holdDelay()),
    };
    press = next;
    options.onActive(true);
  };

  return {
    signal(signal) {
      if (signal === 'down') begin();
      else end(signal === 'up');
    },
    get pressed() {
      return press !== null;
    },
  };
}
