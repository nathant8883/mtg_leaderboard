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
  /** Begin a roll for every position in `values` (the dice's first face) */
  | { type: 'start'; values: Record<number, number> }
  /** Re-randomize the faces of still-rolling dice */
  | { type: 'tick'; values: Record<number, number> }
  | { type: 'beginStopping' }
  | { type: 'stopDie'; position: number; value: number }
  /** Compare the final values of `positions` and mark winner or ties */
  | { type: 'reveal'; positions: number[] }
  /** Re-roll only the tied dice; `values` are their first faces */
  | { type: 'startTiebreaker'; positions: number[]; values: Record<number, number> }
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

function rollingDie(value: number): DieState {
  return {
    currentValue: value,
    finalValue: null,
    isStopped: false,
    isWinner: false,
    isTied: false,
  };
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
        dice[Number(pos)] = rollingDie(value);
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
      if (outcome.type === 'winner') {
        dice[outcome.position] = { ...dice[outcome.position], isWinner: true };
      } else {
        outcome.positions.forEach(pos => {
          dice[pos] = { ...dice[pos], isTied: true };
        });
      }
      return { phase: 'revealing', dice, outcome };
    }

    case 'startTiebreaker': {
      const dice = { ...state.dice };
      action.positions.forEach(pos => {
        dice[pos] = rollingDie(action.values[pos]);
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
