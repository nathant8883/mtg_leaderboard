import { gameReducer, getFacing, tableTurnOrder, turnTime, type MatchState } from '@podpal/core';
import { describe, expect, it } from 'vitest';

import { isTopRow, slotRows } from '@/features/tracker/layout';
import {
  deserializeMatchState,
  newMatchState,
  playAgain,
  serializeMatchState,
  startAssignment,
  startGame,
  startQuickPlay,
} from '@/features/tracker/matchState';

const NOW = new Date('2026-10-20T19:00:00Z');

describe('table layout', () => {
  it('uses 2x2 for 3-4 players and 3x2 for 5-6', () => {
    expect(slotRows(3)).toEqual([[1, 2], [3, 4]]);
    expect(slotRows(4)).toEqual([[1, 2], [3, 4]]);
    expect(slotRows(5)).toEqual([[1, 2, 3], [4, 5, 6]]);
    expect(slotRows(6)).toEqual([[1, 2, 3], [4, 5, 6]]);
  });

  it('rotates positions 1-2 for 3-4 players and 1-3 for 5-6', () => {
    expect([1, 2, 3, 4].map((p) => isTopRow(p, 4))).toEqual([true, true, false, false]);
    expect([1, 2, 3, 4, 5, 6].map((p) => isTopRow(p, 5))).toEqual([true, true, true, false, false, false]);
  });
});

describe('match flow', () => {
  it('quick play seats numbered guests and starts the game', () => {
    const state = startQuickPlay(newMatchState(true), 5, 30, NOW);
    expect(state.currentStep).toBe('game');
    expect(state.players.map((p) => p.playerName)).toEqual(['Player 1', 'Player 2', 'Player 3', 'Player 4', 'Player 5']);
    expect(state.gameState?.playerStates[5].life).toBe(30);
  });

  it('assignment gives odd counts a spare seat; starting drops the empty one', () => {
    const assigning = startAssignment(newMatchState(false), 3, 40);
    expect(assigning.players).toHaveLength(4);
    const slots = assigning.players.map((p) =>
      p.position === 2 ? p : { ...p, playerId: `p${p.position}`, playerName: `P${p.position}`, deckId: `d${p.position}` },
    );
    const playing = startGame(assigning, slots, NOW);
    expect(playing.players.map((p) => p.position)).toEqual([1, 3, 4]);
    expect(Object.keys(playing.gameState!.playerStates)).toEqual(['1', '3', '4']);

    // Play Again restores the full grid with the same seats
    const again = playAgain(playing);
    expect(again.currentStep).toBe('assignment');
    expect(again.players.map((p) => p.playerId)).toEqual(['p1', null, 'p3', 'p4']);
  });

  it('round-trips through JSON with the start time revived', () => {
    const state = startQuickPlay(newMatchState(true), 4, 40, NOW);
    const restored = deserializeMatchState(serializeMatchState(state));
    expect(restored?.gameState?.startTime).toBeInstanceOf(Date);
    expect(restored?.gameState?.startTime.getTime()).toBe(NOW.getTime());
    expect(restored).toEqual(state);
  });

  it('keeps running turn clocks through a save', () => {
    const state = startQuickPlay(newMatchState(true), 4, 40, NOW);
    let game = gameReducer(state.gameState!, { type: 'turnTimersOn', order: tableTurnOrder(4, 'across', [1, 2, 3, 4]), now: 1000 });
    game = gameReducer(game, { type: 'passTurn', now: 31_000 });
    const restored = deserializeMatchState(serializeMatchState({ ...state, gameState: game }))!;
    const clock = restored.gameState!.turnClock!;
    expect(clock).toMatchObject({ on: true, active: 2, since: 31_000 });
    // The clock ran on while the app was away
    expect(turnTime(clock, 2, 91_000)).toEqual({ turn: 60, total: 60 });
    expect(turnTime(clock, 1, 91_000)).toEqual({ turn: null, total: 30 });
  });

  it('rejects unreadable saves', () => {
    expect(deserializeMatchState(null)).toBeNull();
    expect(deserializeMatchState('{oops')).toBeNull();
    expect(deserializeMatchState('{"foo":1}')).toBeNull();
  });
});

describe('facing', () => {
  const seat = (state: MatchState, positions: number[]) =>
    state.players.map((p) =>
      positions.includes(p.position)
        ? { ...p, playerId: `p${p.position}`, playerName: `P${p.position}`, deckId: `d${p.position}` }
        : p,
    );

  it('is across for a new match, and stays across unless setup says otherwise', () => {
    const fresh = newMatchState(false);
    expect(fresh.facing).toBe('across');
    expect(startAssignment(fresh, 4, 40).facing).toBe('across');
    expect(startQuickPlay(newMatchState(true), 4, 40, NOW).facing).toBe('across');
  });

  it('is carried from setup into quick play and seat assignment', () => {
    expect(startQuickPlay(newMatchState(true), 5, 40, NOW, 'outward').facing).toBe('outward');
    expect(startAssignment(newMatchState(false), 5, 40, 'oneway').facing).toBe('oneway');
  });

  it('stays with the match through the game, the winner and Play Again', () => {
    const assigning = startAssignment(newMatchState(false), 4, 40, 'outward');
    const playing = startGame(assigning, seat(assigning, [1, 2, 3, 4]), NOW);
    expect(playing.facing).toBe('outward');
    expect(playAgain(playing).facing).toBe('outward');
  });

  it('survives the saved game', () => {
    const state = startQuickPlay(newMatchState(true), 6, 40, NOW, 'outward');
    expect(deserializeMatchState(serializeMatchState(state))?.facing).toBe('outward');
  });

  it('reads as across in a game saved before Facing, or with a value it does not know', () => {
    const { facing: _dropped, ...before } = startQuickPlay(newMatchState(true), 4, 40, NOW);
    const restored = deserializeMatchState(JSON.stringify(before));
    expect(restored).not.toBeNull();
    expect(restored && 'facing' in restored).toBe(false);
    expect(getFacing(restored)).toBe('across');
    expect(getFacing(deserializeMatchState(JSON.stringify({ ...before, facing: 'diagonal' })))).toBe('across');
    // Carried on from there, the match says across itself
    expect(startAssignment(restored!, 4, 40).facing).toBe('across');
  });

  it('offers 2 players: one seat each way, across or outward', () => {
    const quick = startQuickPlay(newMatchState(true), 2, 20, NOW, 'outward');
    expect(quick.players.map((p) => p.position)).toEqual([1, 2]);
    expect(startAssignment(newMatchState(false), 2, 40).players).toHaveLength(2);
    expect(startAssignment(newMatchState(false), 2, 40, 'outward').players).toHaveLength(2);
  });

  it('gives seat assignment the slots the facing has: no spare seat facing outward', () => {
    expect(startAssignment(newMatchState(false), 3, 40, 'across').players).toHaveLength(4);
    expect(startAssignment(newMatchState(false), 3, 40, 'oneway').players).toHaveLength(4);
    expect(startAssignment(newMatchState(false), 3, 40, 'outward').players).toHaveLength(3);
    expect(startAssignment(newMatchState(false), 5, 40, 'across').players).toHaveLength(6);
    expect(startAssignment(newMatchState(false), 5, 40, 'outward').players).toHaveLength(5);
    expect(startAssignment(newMatchState(false), 5, 40, 'outward').players.map((p) => p.position)).toEqual([1, 2, 3, 4, 5]);
  });

  it('keeps filled seats after Back only while the table is the same one', () => {
    const assigning = startAssignment(newMatchState(false), 4, 40, 'across');
    const filled = { ...assigning, players: seat(assigning, [1, 2]), currentStep: 'setup' as const };
    // Same count, same facing: the seats stay
    expect(startAssignment(filled, 4, 40, 'across').players.map((p) => p.playerId)).toEqual(['p1', 'p2', null, null]);
    // The same four slots turned another way are different seats: start again
    expect(startAssignment(filled, 4, 40, 'outward').players.map((p) => p.playerId)).toEqual([null, null, null, null]);
    expect(startAssignment(filled, 5, 40, 'across').players.every((p) => p.playerId === null)).toBe(true);
  });

  it('Play Again brings back the whole table for its facing', () => {
    // Three players facing outward: three seats, nothing to restore
    const outward = startAssignment(newMatchState(false), 3, 40, 'outward');
    const playedOutward = startGame(outward, seat(outward, [1, 2, 3]), NOW);
    expect(playAgain(playedOutward).players.map((p) => p.playerId)).toEqual(['p1', 'p2', 'p3']);
    // Three players facing one way: the spare slot comes back, as it does facing across
    const oneway = startAssignment(newMatchState(false), 3, 40, 'oneway');
    const playedOneway = startGame(oneway, seat(oneway, [1, 3, 4]), NOW);
    expect(playedOneway.players.map((p) => p.position)).toEqual([1, 3, 4]);
    expect(playAgain(playedOneway).players.map((p) => p.playerId)).toEqual(['p1', null, 'p3', 'p4']);
  });
});
