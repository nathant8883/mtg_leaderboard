import { describe, expect, it } from 'vitest';

import { gameTurns } from '../src/areas/games';
import { buildMatchRequest } from '../src/match/buildMatchRequest';
import { createInitialGameState, gameReducer } from '../src/game/gameReducer';
import { placeSeats, seatGeometry } from '../src/game/seatGeometry';
import { formatTurnTime, tableTurnOrder, turnOrder, turnPointer, turnTime } from '../src/game/turns';
import type { PlayerSlot } from '../src/types/game';

const around = (count: number, facing: 'across' | 'outward' | 'oneway') => {
  const geometry = seatGeometry(count, facing);
  const players = Array.from({ length: count }, (_, i) => i + 1);
  return turnOrder(geometry, players);
};
// Rotated so it starts at 1, to compare orders
const from1 = (order: number[]) => [...order.slice(order.indexOf(1)), ...order.slice(0, order.indexOf(1))];

describe('turn timers', () => {
  it('goes clockwise round the table at every size and facing', () => {
    // Across and one way: the far row left to right, then the near row right to left
    expect(from1(around(4, 'across'))).toEqual([1, 2, 4, 3]);
    expect(from1(around(3, 'across'))).toEqual([1, 2, 3]);
    expect(from1(around(6, 'across'))).toEqual([1, 2, 3, 6, 5, 4]);
    expect(from1(around(5, 'oneway'))).toEqual([1, 2, 3, 5, 4]);
    expect(from1(around(2, 'across'))).toEqual([1, 2]);
    // Outward: left end, far row, right end, near row
    for (const count of [3, 4, 5, 6]) {
      const geometry = seatGeometry(count, 'outward');
      const order = around(count, 'outward');
      expect(order).toHaveLength(count);
      const ends = (rotation: number) => geometry.slots.filter((s) => s.rotation === rotation).map((s) => s.position);
      const far = geometry.slots.filter((s) => s.rotation === 180).sort((a, b) => a.col - b.col).map((s) => s.position);
      const near = geometry.slots.filter((s) => s.rotation === 0).sort((a, b) => b.col - a.col).map((s) => s.position);
      const expected = [...ends(90), ...far, ...ends(-90), ...near];
      const start = order.indexOf(expected[0]);
      expect([...order.slice(start), ...order.slice(0, start)]).toEqual(expected);
    }
  });

  it('follows players who chose their own slots', () => {
    const geometry = seatGeometry(3, 'across');
    // Three players with the far-right corner left free: they sit in 1, 3 and 4
    const placed = placeSeats(geometry, [1, 3, 4]);
    const occupied = new Map(placed.flatMap((s) => (s.occupant == null ? [] : [[s.position, s.occupant] as const])));
    expect(from1(turnOrder(geometry, [1, 3, 4], occupied))).toEqual([1, 4, 3]);
  });

  it('runs one clock at a time, passes clockwise and skips players who are out', () => {
    let state = createInitialGameState([1, 2, 3, 4], 40, new Date(0));
    state = gameReducer(state, { type: 'setFirstPlayer', position: 2 });
    state = gameReducer(state, { type: 'turnTimersOn', order: [1, 2, 4, 3], now: 1000 });
    expect(state.turnClock).toMatchObject({ on: true, active: 2, turns: { 2: 1 } });
    expect(turnTime(state.turnClock!, 2, 6500)).toEqual({ turn: 5, total: 5 });
    expect(turnTime(state.turnClock!, 4, 6500)).toEqual({ turn: null, total: 0 });

    state = gameReducer(state, { type: 'passTurn', now: 11_000 });
    expect(state.turnClock).toMatchObject({ active: 4, spent: { 2: 10_000 }, turns: { 2: 1, 4: 1 } });

    // 3 is out: 4 passes to 1
    state = gameReducer(state, { type: 'forceEliminate', position: 3, now: 12_000 });
    state = gameReducer(state, { type: 'passTurn', now: 14_000 });
    expect(state.turnClock?.active).toBe(1);
    expect(state.turnClock?.spent[4]).toBe(3000);
  });

  it('hands a mistaken turn to the right seat, time and count with it', () => {
    let state = createInitialGameState([1, 2, 3], 40, new Date(0));
    state = gameReducer(state, { type: 'turnTimersOn', order: [1, 2, 3], now: 0 });
    state = gameReducer(state, { type: 'passTurn', now: 5000 });
    state = gameReducer(state, { type: 'handTurn', position: 3, now: 7000 });
    expect(state.turnClock).toMatchObject({ active: 3, spent: { 1: 5000, 3: 2000 }, turns: { 1: 1, 2: 0, 3: 1 } });
  });

  it('stops and starts again where it was', () => {
    let state = createInitialGameState([1, 2], 40, new Date(0));
    state = gameReducer(state, { type: 'turnTimersOn', order: [1, 2], now: 0 });
    state = gameReducer(state, { type: 'turnTimersOff', now: 4000 });
    expect(state.turnClock).toMatchObject({ on: false, active: 1, since: null, spent: { 1: 4000 } });
    expect(turnTime(state.turnClock!, 1, 99_000).total).toBe(4);
    state = gameReducer(state, { type: 'turnTimersOn', order: [1, 2], now: 50_000 });
    expect(state.turnClock).toMatchObject({ on: true, active: 1, since: 50_000, turns: { 1: 1 } });
  });

  it('saves each registered player\'s time and turns with the result', () => {
    const slot = (position: number, id: string | null): PlayerSlot => ({
      position, playerId: id, playerName: id ?? 'Guest', deckId: id ? `deck-${id}` : null, deckName: '', commanderName: '', commanderImageUrl: '', isGuest: !id,
    });
    const players = [slot(1, 'ann'), slot(2, 'ben'), slot(3, null)];
    let state = createInitialGameState([1, 2, 3], 40, new Date(0));
    state = gameReducer(state, { type: 'turnTimersOn', order: [1, 2, 3], now: 0 });
    state = gameReducer(state, { type: 'passTurn', now: 61_000 });
    const request = buildMatchRequest(players, state, players[0] as PlayerSlot & { playerId: string; deckId: string }, { now: 91_400 });
    expect(request.turn_times).toEqual({ ann: { seconds: 61, turns: 1 }, ben: { seconds: 30, turns: 1 } });
    const without = buildMatchRequest(players, createInitialGameState([1, 2, 3], 40, new Date(0)), players[0] as PlayerSlot & { playerId: string; deckId: string });
    expect(without.turn_times).toBeUndefined();
  });

  it('writes a clock as m:ss', () => {
    expect([0, 9, 75, 600, 3725].map(formatTurnTime)).toEqual(['0:00', '0:09', '1:15', '10:00', '1:02:05']);
  });

  it('orders a live game by the seats its players sit in, and aims the pointer at them', () => {
    expect(from1(tableTurnOrder(4, 'across', [1, 2, 3, 4]))).toEqual([1, 2, 4, 3]);
    expect(from1(tableTurnOrder(3, 'across', [1, 3, 4]))).toEqual([1, 4, 3]);
    // 4 across on 844 by 390: seat 1 is up and left, seat 4 down and right
    expect(turnPointer(4, 'across', [1, 2, 3, 4], 1, 844, 390)).toBeCloseTo(-65.2, 0);
    expect(turnPointer(4, 'across', [1, 2, 3, 4], 4, 844, 390)).toBeCloseTo(114.8, 0);
    // The left end facing outward: straight left
    const left = seatGeometry(6, 'outward').slots.find((s) => s.rotation === 90)!.position;
    expect(turnPointer(6, 'outward', [1, 2, 3, 4, 5, 6], left, 844, 390)).toBeCloseTo(-90, 5);
  });

  it('lists each player\'s turns on the game page in finishing order', () => {
    const seat = (id: string, place: number, seconds: number | null, turns: number | null) => ({
      player_id: id, player_name: id, elimination_order: place, is_winner: place === 1, turn_seconds: seconds, turns,
    });
    const game = { winner_player_id: 'jess', players: [seat('owen', 3, 1265, 8), seat('jess', 1, 1870, 10), seat('nathan', 2, 1722, 1), seat('guest', 4, null, null)] };
    expect(gameTurns(game).map((r) => [r.seat.player_id, r.time, r.turns, Number(r.share.toFixed(2))])).toEqual([
      ['jess', '31:10', '10 turns', 1],
      ['nathan', '28:42', '1 turn', 0.92],
      ['owen', '21:05', '8 turns', 0.68],
    ]);
    expect(gameTurns({ winner_player_id: 'a', players: [seat('a', 1, null, null)] })).toEqual([]);
  });
});
