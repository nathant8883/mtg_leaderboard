/**
 * The first-player roll in time. Every die's look is a pure function of how long it has been
 * rolling, when it lands, and when it won or lost, so web and phones draw the same frame.
 *
 * All dice roll for ROLL_MS, then land one by one STOP_GAP_MS apart in a shuffled order; the
 * order is drawn when the roll starts so each die knows from the first frame when it lands. The
 * high roll is revealed REVEAL_AFTER_MS after the last lands; the winner's die then plays its win
 * for WIN_HOLD_MS before the game starts with them. A tie re-rolls the tied dice for TIE_ROLL_MS.
 */

export const ROLL_MS = 1500;
export const STOP_GAP_MS = 200;
export const TIE_ROLL_MS = 1200;
export const REVEAL_AFTER_MS = 300;
export const WIN_HOLD_MS = 1700;
export const TIE_HOLD_MS = 1000;

export interface RollSchedule {
  /** ms after the roll begins that each position's die lands */
  lands: Record<number, number>;
  /** ms after the roll begins that the high roll is revealed */
  revealAt: number;
}

/** When each die lands: all after `rollMs`, one every STOP_GAP_MS in an order shuffled by `random`. */
export function rollSchedule(positions: number[], random: () => number, rollMs: number = ROLL_MS): RollSchedule {
  const order = positions.map((position) => ({ position, key: random() })).sort((a, b) => a.key - b.key);
  const lands: Record<number, number> = {};
  order.forEach(({ position }, i) => {
    lands[position] = rollMs + i * STOP_GAP_MS;
  });
  return { lands, revealAt: rollMs + Math.max(0, order.length - 1) * STOP_GAP_MS + REVEAL_AFTER_MS };
}

/** The faces a die flicks through while it rolls: fast, then slowing until it lands. */
export function rollTicks(t: number, landAt: number, slow = 160): { n: number; since: number; interval: number } {
  const until = Math.max(0, Math.min(t, landAt));
  let n = 0;
  let at = 0;
  let interval = 60;
  while (at + interval <= until) {
    at += interval;
    n++;
    interval = 60 + slow * Math.pow(at / Math.max(1, landAt), 2);
  }
  return { n, since: until - at, interval };
}

/** The face showing: a flick of faces while rolling, its own once it has landed. */
export function rollFace(t: number, landAt: number, value: number | null, seed: number, slow = 160): number {
  if (t >= landAt && value != null) return value;
  const { n } = rollTicks(t, landAt, slow);
  return ((n * 7 + seed * 5 + 3) % 20) + 1;
}
