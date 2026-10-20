import { describe, expect, it } from 'vitest';
import {
  diceRollReducer,
  getDiceRollOutcome,
  initialDiceRollState,
  rollDie,
  type DiceRollAction,
  type DiceRollState,
} from '../src';

function run(state: DiceRollState, ...actions: DiceRollAction[]): DiceRollState {
  return actions.reduce(diceRollReducer, state);
}

const started = run(initialDiceRollState, { type: 'start', values: { 1: 5, 2: 6, 3: 7, 4: 8 } });

describe('rollDie', () => {
  it('maps [0, 1) onto 1-20', () => {
    expect(rollDie(0)).toBe(1);
    expect(rollDie(0.999999)).toBe(20);
    expect(rollDie(0.5)).toBe(11);
  });
});

describe('diceRollReducer', () => {
  it('start puts every die rolling', () => {
    expect(started.phase).toBe('rolling');
    expect(started.outcome).toBeNull();
    expect(started.dice[3]).toEqual({ currentValue: 7, finalValue: null, isStopped: false, isWinner: false, isTied: false });
  });

  it('start is ignored unless idle', () => {
    expect(diceRollReducer(started, { type: 'start', values: { 1: 1 } })).toBe(started);
  });

  it('tick only changes dice that are still rolling', () => {
    const state = run(
      started,
      { type: 'beginStopping' },
      { type: 'stopDie', position: 1, value: 12 },
      { type: 'tick', values: { 1: 3, 2: 3, 9: 3 } },
    );
    expect(state.dice[1].currentValue).toBe(12);
    expect(state.dice[2].currentValue).toBe(3);
    expect(state.dice[9]).toBeUndefined();
  });

  it('a single high roll wins', () => {
    const state = run(
      started,
      { type: 'beginStopping' },
      { type: 'stopDie', position: 1, value: 4 },
      { type: 'stopDie', position: 2, value: 19 },
      { type: 'stopDie', position: 3, value: 11 },
      { type: 'stopDie', position: 4, value: 2 },
      { type: 'reveal', positions: [1, 2, 3, 4] },
    );
    expect(state.phase).toBe('revealing');
    expect(state.outcome).toEqual({ type: 'winner', position: 2 });
    expect(state.dice[2]).toMatchObject({ finalValue: 19, isStopped: true, isWinner: true });
    expect(state.dice[1].isWinner).toBe(false);
  });

  it('ties re-roll only the tied dice until there is a winner', () => {
    let state = run(
      started,
      { type: 'beginStopping' },
      { type: 'stopDie', position: 1, value: 17 },
      { type: 'stopDie', position: 2, value: 3 },
      { type: 'stopDie', position: 3, value: 17 },
      { type: 'stopDie', position: 4, value: 9 },
      { type: 'reveal', positions: [1, 2, 3, 4] },
    );
    expect(state.outcome).toEqual({ type: 'tie', positions: [1, 3] });
    expect(state.dice[1].isTied).toBe(true);
    expect(state.dice[3].isTied).toBe(true);
    expect(state.dice[2].isTied).toBe(false);

    state = run(state, { type: 'startTiebreaker', positions: [1, 3], values: { 1: 8, 3: 9 } });
    expect(state.phase).toBe('rolling');
    expect(state.outcome).toBeNull();
    expect(state.dice[1]).toEqual({ currentValue: 8, finalValue: null, isStopped: false, isWinner: false, isTied: false });
    // Knocked-out dice keep their final values on display
    expect(state.dice[2]).toMatchObject({ finalValue: 3, isStopped: true, isTied: false });

    state = run(
      state,
      { type: 'beginStopping' },
      { type: 'stopDie', position: 3, value: 14 },
      { type: 'stopDie', position: 1, value: 6 },
      { type: 'reveal', positions: [1, 3] },
    );
    expect(state.outcome).toEqual({ type: 'winner', position: 3 });
    expect(state.dice[3].isWinner).toBe(true);
  });

  it('reveal only compares the given positions', () => {
    const dice = run(
      started,
      { type: 'stopDie', position: 1, value: 20 },
      { type: 'stopDie', position: 2, value: 5 },
    ).dice;
    expect(getDiceRollOutcome(dice, [2, 3])).toEqual({ type: 'winner', position: 2 }); // 3 has no final value -> 0
  });

  it('reset returns to idle', () => {
    expect(diceRollReducer(started, { type: 'reset' })).toEqual(initialDiceRollState);
  });
});
