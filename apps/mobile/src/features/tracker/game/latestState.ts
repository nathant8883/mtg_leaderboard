/**
 * The newest game state, for handlers that fire faster than the screen draws.
 *
 * The game's state lives above the live game and comes back down as a prop. A
 * press reads `current`, works out the next state and `issue`s it, so the
 * press after it starts from there without waiting for a draw. Each draw
 * reports the prop it was given with `drawn`.
 *
 * A draw reports in late: React runs it after the fact, and a quick press can
 * land first. The state it reports is then one this screen made earlier and
 * has since moved past, so it is left alone: taking it would throw away the
 * press made in between. Only a state from elsewhere replaces `current`.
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
  const issued = new WeakSet<T>();
  return {
    get current() {
      return current;
    },
    issue(next) {
      issued.add(next);
      current = next;
    },
    drawn(prop) {
      if (!issued.has(prop)) current = prop;
    },
  };
}
