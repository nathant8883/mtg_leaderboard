/**
 * First-player d20 roll-off.
 *
 * Flow: start (all dice rolling) -> beginStopping -> stopDie per position ->
 * reveal. A single high roll wins; on a tie only the tied dice re-roll
 * (startTiebreaker), and the cycle repeats until there's one winner.
 *
 * Randomness and timing stay with the caller: every action that needs a die
 * value carries it, so the reducer is deterministic.
 */

// 'tiebreaker' is kept for compatibility; startTiebreaker moves straight to 'rolling'
export type DiceRollPhase = 'idle' | 'rolling' | 'stopping' | 'revealing' | 'tiebreaker';

export interface DieState {
  currentValue: number;
  finalValue: number | null;
  isStopped: boolean;
  isWinner: boolean;
  isTied: boolean;
  /** When this die began its current roll (epoch ms), and how long after that it lands */
  rolledAt?: number;
  landsIn?: number;
  /** When it won, or dropped out of the roll (epoch ms) */
  wonAt?: number;
  lostAt?: number;
}

export type DiceRollOutcome =
  | { type: 'winner'; position: number }
  | { type: 'tie'; positions: number[] };

export interface DiceRollState {
  phase: DiceRollPhase;
  dice: Record<number, DieState>;
  /** Set by 'reveal'; tells the caller whether to select a first player or re-roll */
  outcome: DiceRollOutcome | null;
}

export type DiceRollAction =
  /**
   * Begin a roll for every position in `values` (the dice's first face). With `now` and `lands`
   * (rollSchedule) each die knows from the start when it lands, for the dice drawings.
   */
  | { type: 'start'; values: Record<number, number>; now?: number; lands?: Record<number, number> }
  /** Re-randomize the faces of still-rolling dice */
  | { type: 'tick'; values: Record<number, number> }
  | { type: 'beginStopping' }
  | { type: 'stopDie'; position: number; value: number }
  /** Compare the final values of `positions` and mark winner or ties */
  | { type: 'reveal'; positions: number[]; now?: number }
  /** Re-roll only the tied dice; `values` are their first faces */
  | { type: 'startTiebreaker'; positions: number[]; values: Record<number, number>; now?: number; lands?: Record<number, number> }
  | { type: 'reset' };

export const initialDiceRollState: DiceRollState = {
  phase: 'idle',
  dice: {},
  outcome: null,
};

export const DIE_SIDES = 20;

/** Map a uniform [0, 1) random number to a d20 face */
export function rollDie(random: number): number {
  return Math.floor(random * DIE_SIDES) + 1;
}

function rollingDie(value: number, now?: number, landsIn?: number): DieState {
  const die: DieState = {
    currentValue: value,
    finalValue: null,
    isStopped: false,
    isWinner: false,
    isTied: false,
  };
  if (now != null && landsIn != null) {
    die.rolledAt = now;
    die.landsIn = landsIn;
  }
  return die;
}

/** Winner or tie among `positions`; dice without a final value count as 0 */
export function getDiceRollOutcome(dice: Record<number, DieState>, positions: number[]): DiceRollOutcome {
  const values = positions.map(pos => ({
    position: pos,
    value: dice[pos]?.finalValue || 0,
  }));
  const maxValue = Math.max(...values.map(v => v.value));
  const winners = values.filter(v => v.value === maxValue);

  if (winners.length === 1) {
    return { type: 'winner', position: winners[0].position };
  }
  return { type: 'tie', positions: winners.map(w => w.position) };
}

export function diceRollReducer(state: DiceRollState, action: DiceRollAction): DiceRollState {
  switch (action.type) {
    case 'start': {
      if (state.phase !== 'idle') return state;
      const dice: Record<number, DieState> = {};
      Object.entries(action.values).forEach(([pos, value]) => {
        dice[Number(pos)] = rollingDie(value, action.now, action.lands?.[Number(pos)]);
      });
      return { phase: 'rolling', dice, outcome: null };
    }

    case 'tick': {
      const dice = { ...state.dice };
      Object.entries(action.values).forEach(([posKey, value]) => {
        const pos = Number(posKey);
        if (dice[pos] && !dice[pos].isStopped) {
          dice[pos] = { ...dice[pos], currentValue: value };
        }
      });
      return { ...state, dice };
    }

    case 'beginStopping':
      return { ...state, phase: 'stopping' };

    case 'stopDie':
      return {
        ...state,
        dice: {
          ...state.dice,
          [action.position]: {
            ...state.dice[action.position],
            currentValue: action.value,
            finalValue: action.value,
            isStopped: true,
          },
        },
      };

    case 'reveal': {
      const outcome = getDiceRollOutcome(state.dice, action.positions);
      const dice = { ...state.dice };
      const now = action.now;
      if (outcome.type === 'winner') {
        dice[outcome.position] = { ...dice[outcome.position], isWinner: true, ...(now != null && { wonAt: now }) };
      } else {
        outcome.positions.forEach(pos => {
          dice[pos] = { ...dice[pos], isTied: true };
        });
      }
      if (now != null) {
        const stay = outcome.type === 'winner' ? [outcome.position] : outcome.positions;
        action.positions.filter((pos) => !stay.includes(pos) && dice[pos]).forEach((pos) => {
          dice[pos] = { ...dice[pos], lostAt: now };
        });
      }
      return { phase: 'revealing', dice, outcome };
    }

    case 'startTiebreaker': {
      const dice = { ...state.dice };
      action.positions.forEach(pos => {
        dice[pos] = rollingDie(action.values[pos], action.now, action.lands?.[pos]);
      });
      // Non-tied dice drop out of play but keep their final values visible
      Object.keys(dice).forEach(posKey => {
        const pos = Number(posKey);
        if (!action.positions.includes(pos)) {
          dice[pos] = { ...dice[pos], isTied: false };
        }
      });
      return { phase: 'rolling', dice, outcome: null };
    }

    case 'reset':
      return initialDiceRollState;
  }
}

/**
 * Where a die is in its roll at `now`, for drawing it (drawDie): how long it has rolled, when it
 * lands, its face once it has one, and when it won or lost. Null for a die rolled without times.
 */
export function dieMoment(die: DieState, now: number): { t: number; landAt: number; value: number | null; winAt: number | null; lostAt: number | null } | null {
  if (die.rolledAt == null || die.landsIn == null) return null;
  return {
    t: Math.max(0, now - die.rolledAt),
    landAt: die.landsIn,
    value: die.finalValue,
    winAt: die.wonAt != null ? die.wonAt - die.rolledAt : null,
    lostAt: die.lostAt != null ? die.lostAt - die.rolledAt : null,
  };
}
