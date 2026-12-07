/**
 * The newest game state, for handlers that fire faster than the screen draws.
 *
 * The game's state lives above the live game and comes back down as a prop. A
 * press reads `current`, works out the next state and `issue`s it, so the
 * press after it starts from there without waiting for a draw. Each draw
 * reports the prop it was given with `drawn`.
 */
export interface LatestState<T extends object> {
  readonly current: T;
  /** A state this screen has just made and sent up */
  issue: (next: T) => void;
  /** The state a draw was given */
  drawn: (prop: T) => void;
}

export function createLatestState<T extends object>(initial: T): LatestState<T> {
  let current = initial;
  return {
    get current() {
      return current;
    },
    issue(next) {
      current = next;
    },
    drawn(prop) {
      current = prop;
    },
  };
}
