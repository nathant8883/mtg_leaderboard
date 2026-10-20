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

  it('rejects unreadable saves', () => {
    expect(deserializeMatchState(null)).toBeNull();
    expect(deserializeMatchState('{oops')).toBeNull();
    expect(deserializeMatchState('{"foo":1}')).toBeNull();
  });
});
