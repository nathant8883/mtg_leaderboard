import { describe, expect, it } from 'vitest';
import {
  createInitialGameState,
  gameReducer,
  getAlivePlayers,
  getAlivePositions,
  getCommanderDamage,
  getKillDisplay,
  getScoopPhrase,
  getTotalSlots,
  getWinnerPosition,
  isLethalCommanderDamage,
  allEliminationsConfirmed,
  counterOf,
  type ActiveGameState,
  type GameAction,
  type PlayerSlot,
} from '../src';

const START = new Date(2026, 9, 20, 19, 30);

function game(life = 40, positions = [1, 2, 3, 4]): ActiveGameState {
  return createInitialGameState(positions, life, START);
}

function apply(state: ActiveGameState, ...actions: GameAction[]): ActiveGameState {
  return actions.reduce(gameReducer, state);
}

function slot(position: number, extra: Partial<PlayerSlot> = {}): PlayerSlot {
  return {
    position,
    playerId: `p${position}`,
    playerName: `Player ${position}`,
    deckId: `d${position}`,
    deckName: `Deck ${position}`,
    commanderName: '',
    commanderImageUrl: '',
    isGuest: false,
    ...extra,
  };
}

describe('createInitialGameState', () => {
  it('creates a fresh player state per position', () => {
    const state = game(40, [1, 3, 4]);
    expect(state.startTime).toBe(START);
    expect(state.elapsedSeconds).toBe(0);
    expect(state.firstPlayerPosition).toBeUndefined();
    expect(Object.keys(state.playerStates)).toEqual(['1', '3', '4']);
    expect(state.playerStates[3]).toEqual({
      life: 40,
      eliminated: false,
      eliminatedAt: null,
      revived: false,
      forceEliminated: false,
      commanderDamage: {},
      eliminationConfirmed: false,
    });
  });
});

describe('lifeChange', () => {
  it('adjusts life without mutating the previous state', () => {
    const before = game();
    const after = gameReducer(before, { type: 'lifeChange', position: 2, delta: -5, now: 1 });
    expect(after.playerStates[2].life).toBe(35);
    expect(before.playerStates[2].life).toBe(40);
    expect(after.playerStates[1]).toBe(before.playerStates[1]);
  });

  it('floors at 0 and eliminates with a timestamp', () => {
    const state = apply(game(5), { type: 'lifeChange', position: 1, delta: -10, now: 1000 });
    expect(state.playerStates[1]).toMatchObject({ life: 0, eliminated: true, eliminatedAt: 1000 });
  });

  it('leaves eliminatedAt alone when not eliminating', () => {
    const state = apply(game(), { type: 'lifeChange', position: 1, delta: 1, now: 1000 });
    expect(state.playerStates[1].eliminatedAt).toBeNull();
    expect(state.playerStates[1].eliminated).toBe(false);
  });

  it('lets a revived player go negative without being eliminated', () => {
    const state = apply(
      game(1),
      { type: 'lifeChange', position: 1, delta: -1, now: 1000 },
      { type: 'revive', position: 1 },
      { type: 'lifeChange', position: 1, delta: -3, now: 2000 },
    );
    expect(state.playerStates[1]).toMatchObject({ life: -3, eliminated: false, eliminatedAt: null, revived: true });
  });
});

describe('commanderDamageChange', () => {
  it('records damage per opponent and also reduces life', () => {
    const state = apply(
      game(),
      { type: 'commanderDamageChange', position: 1, fromPosition: 2, delta: 5, now: 1 },
      { type: 'commanderDamageChange', position: 1, fromPosition: 3, delta: 2, now: 2 },
    );
    expect(state.playerStates[1].commanderDamage).toEqual({ 2: 5, 3: 2 });
    expect(state.playerStates[1].life).toBe(33);
    expect(getCommanderDamage(state, 1, 2)).toBe(5);
    expect(getCommanderDamage(state, 1, 4)).toBe(0);
  });

  it('decrementing heals life by only the damage actually removed', () => {
    const state = apply(
      game(),
      { type: 'commanderDamageChange', position: 1, fromPosition: 2, delta: 2, now: 1 },
      { type: 'commanderDamageChange', position: 1, fromPosition: 2, delta: -5, now: 2 },
    );
    expect(getCommanderDamage(state, 1, 2)).toBe(0);
    expect(state.playerStates[1].life).toBe(40);

    // At 0 damage a decrement is a no-op for life, but still writes the key
    const atZero = apply(game(), { type: 'commanderDamageChange', position: 1, fromPosition: 3, delta: -1, now: 1 });
    expect(atZero.playerStates[1].life).toBe(40);
    expect(atZero.playerStates[1].commanderDamage).toEqual({ 3: 0 });
  });

  it('21 from one commander is lethal even with life remaining', () => {
    let state = apply(game(), { type: 'commanderDamageChange', position: 1, fromPosition: 2, delta: 20, now: 1 });
    expect(state.playerStates[1]).toMatchObject({ life: 20, eliminated: false });
    expect(isLethalCommanderDamage(20)).toBe(false);

    state = apply(state, { type: 'commanderDamageChange', position: 1, fromPosition: 2, delta: 1, now: 500 });
    expect(state.playerStates[1]).toMatchObject({ life: 19, eliminated: true, eliminatedAt: 500 });
    expect(isLethalCommanderDamage(getCommanderDamage(state, 1, 2))).toBe(true);
  });

  it('20 + 20 from two different commanders is not lethal', () => {
    const state = apply(
      game(),
      { type: 'commanderDamageChange', position: 1, fromPosition: 2, delta: 20, now: 1 },
      { type: 'commanderDamageChange', position: 1, fromPosition: 3, delta: 19, now: 2 },
    );
    expect(state.playerStates[1]).toMatchObject({ life: 1, eliminated: false });
  });

  it('eliminates a non-revived player when life hits 0', () => {
    const state = apply(game(10), { type: 'commanderDamageChange', position: 1, fromPosition: 2, delta: 10, now: 7 });
    expect(state.playerStates[1]).toMatchObject({ life: 0, eliminated: true, eliminatedAt: 7 });
  });

  it('undoing the lethal hit un-eliminates but keeps the old timestamp', () => {
    const state = apply(
      game(),
      { type: 'commanderDamageChange', position: 1, fromPosition: 2, delta: 21, now: 100 },
      { type: 'commanderDamageChange', position: 1, fromPosition: 2, delta: -1, now: 200 },
    );
    expect(state.playerStates[1]).toMatchObject({ life: 20, eliminated: false, eliminatedAt: 100 });
  });

  it('every further lethal hit re-stamps eliminatedAt', () => {
    const state = apply(
      game(),
      { type: 'commanderDamageChange', position: 1, fromPosition: 2, delta: 21, now: 100 },
      { type: 'commanderDamageChange', position: 1, fromPosition: 2, delta: 1, now: 300 },
    );
    expect(state.playerStates[1].eliminatedAt).toBe(300);
  });
});

describe('revive', () => {
  it('clears elimination and its confirmation but keeps life', () => {
    const state = apply(
      game(3),
      { type: 'lifeChange', position: 2, delta: -3, now: 1000 },
      { type: 'selectKiller', position: 2, killerPlayerId: 'p1' },
      { type: 'revive', position: 2 },
    );
    expect(state.playerStates[2]).toEqual({
      life: 0,
      eliminated: false,
      eliminatedAt: null,
      revived: true,
      forceEliminated: false,
      commanderDamage: {},
      eliminatedByPlayerId: undefined,
      eliminationType: undefined,
      eliminationConfirmed: false,
    });
  });

  it('cannot revive a force-eliminated player (returns the same state)', () => {
    const eliminated = apply(game(), { type: 'forceEliminate', position: 3, now: 1 });
    expect(gameReducer(eliminated, { type: 'revive', position: 3 })).toBe(eliminated);
  });

  it('after a commander-damage death: keeps the damage, life changes never re-eliminate, the same commander does', () => {
    let state = apply(
      game(),
      { type: 'commanderDamageChange', position: 1, fromPosition: 2, delta: 21, now: 100 },
      { type: 'revive', position: 1 },
    );
    expect(state.playerStates[1]).toMatchObject({ eliminated: false, revived: true, eliminatedAt: null, life: 19 });
    expect(getCommanderDamage(state, 1, 2)).toBe(21);

    // Life can now go below zero without elimination
    state = apply(state, { type: 'lifeChange', position: 1, delta: -25, now: 200 });
    expect(state.playerStates[1]).toMatchObject({ life: -6, eliminated: false });

    // A different commander only matters at 21 of its own
    state = apply(state, { type: 'commanderDamageChange', position: 1, fromPosition: 3, delta: 5, now: 300 });
    expect(state.playerStates[1]).toMatchObject({ life: -11, eliminated: false });

    // Another hit from the lethal commander re-eliminates: its total is still >= 21
    const hit = apply(state, { type: 'commanderDamageChange', position: 1, fromPosition: 2, delta: 1, now: 400 });
    expect(hit.playerStates[1]).toMatchObject({ life: -12, eliminated: true, eliminatedAt: 400 });

    // Correcting it down to 20 does not (revived players survive life <= 0)
    const healed = apply(state, { type: 'commanderDamageChange', position: 1, fromPosition: 2, delta: -1, now: 400 });
    expect(healed.playerStates[1]).toMatchObject({ life: -10, eliminated: false, eliminatedAt: null });
  });
});

describe('kill vs scoop', () => {
  const dead = apply(game(1), { type: 'lifeChange', position: 4, delta: -1, now: 10 });

  it('selectKiller records the killer and confirms', () => {
    const state = gameReducer(dead, { type: 'selectKiller', position: 4, killerPlayerId: 'p2' });
    expect(state.playerStates[4]).toMatchObject({
      eliminatedByPlayerId: 'p2',
      eliminationType: 'kill',
      eliminationConfirmed: true,
      eliminated: true,
      eliminatedAt: 10,
    });
  });

  it('selectScoop clears any killer and confirms', () => {
    const killed = gameReducer(dead, { type: 'selectKiller', position: 4, killerPlayerId: 'p2' });
    const state = gameReducer(killed, { type: 'selectScoop', position: 4 });
    expect(state.playerStates[4]).toMatchObject({ eliminationType: 'scoop', eliminationConfirmed: true });
    expect(state.playerStates[4].eliminatedByPlayerId).toBeUndefined();
  });
});

describe('forceEliminate', () => {
  it('eliminates regardless of life and marks it unrevivable, unconfirmed', () => {
    const state = apply(game(), { type: 'forceEliminate', position: 2, now: 999 });
    expect(state.playerStates[2]).toMatchObject({
      life: 40,
      eliminated: true,
      eliminatedAt: 999,
      forceEliminated: true,
      eliminationConfirmed: false,
    });
  });
});

describe('first player and elapsed time', () => {
  it('sets and clears the first player', () => {
    const set = gameReducer(game(), { type: 'setFirstPlayer', position: 3 });
    expect(set.firstPlayerPosition).toBe(3);
    const cleared = gameReducer(set, { type: 'clearFirstPlayer' });
    expect(cleared.firstPlayerPosition).toBeUndefined();
    expect('firstPlayerPosition' in cleared).toBe(true);
  });

  it('records elapsed seconds', () => {
    expect(gameReducer(game(), { type: 'setElapsedSeconds', seconds: 1234 }).elapsedSeconds).toBe(1234);
  });
});

describe('selectors', () => {
  it('alive players and winner detection need confirmed eliminations', () => {
    const players = [1, 2, 3].map(p => slot(p));
    let state = apply(
      game(1, [1, 2, 3]),
      { type: 'lifeChange', position: 1, delta: -1, now: 1 },
      { type: 'lifeChange', position: 2, delta: -1, now: 2 },
    );
    expect(getAlivePositions(state)).toEqual([3]);
    expect(getAlivePlayers(players, state).map(p => p.position)).toEqual([3]);
    expect(allEliminationsConfirmed(state)).toBe(false);
    expect(getWinnerPosition(state)).toBeNull();

    state = apply(state, { type: 'selectKiller', position: 1, killerPlayerId: 'p3' });
    expect(getWinnerPosition(state)).toBeNull();
    state = apply(state, { type: 'selectScoop', position: 2 });
    expect(getWinnerPosition(state)).toBe(3);
  });

  it('no winner while two or more remain', () => {
    expect(getWinnerPosition(game())).toBeNull();
  });

  it('getTotalSlots pads odd counts to a rectangle', () => {
    expect([2, 3, 4, 5, 6].map(getTotalSlots)).toEqual([2, 4, 4, 6, 6]);
  });

  it('kill display uses the killer\'s custom messages or falls back to their name', () => {
    const players = [slot(1, { killMessages: ['Bonk', 'Splat'] }), slot(2)];
    // seed = sum of char codes of 'p1' (112 + 49 = 161) + victim position
    expect(getKillDisplay(players, 'p1', 3)).toBe(['Bonk', 'Splat'][(161 + 3) % 2]);
    expect(getKillDisplay(players, 'p1', 4)).toBe(['Bonk', 'Splat'][(161 + 4) % 2]);
    expect(getKillDisplay(players, 'p2', 1)).toBe('by Player 2');
    expect(getKillDisplay(players, undefined, 1)).toBe('');
    expect(getKillDisplay(players, 'nobody', 1)).toBe('');
  });

  it('scoop phrase is stable per position', () => {
    expect(getScoopPhrase(1)).toBe('Folded under pressure');
    expect(getScoopPhrase(11)).toBe(getScoopPhrase(1));
  });
});

describe('a full 4-player game', () => {
  it('plays out to a winner with placements by elimination time', () => {
    let state = game(40);
    state = apply(state, { type: 'setFirstPlayer', position: 2 });

    // Player 4 takes a beating and dies at t=100, killed by player 1
    state = apply(
      state,
      { type: 'lifeChange', position: 4, delta: -10, now: 50 },
      { type: 'lifeChange', position: 4, delta: -10, now: 60 },
      { type: 'lifeChange', position: 4, delta: -30, now: 100 },
    );
    expect(getWinnerPosition(state)).toBeNull();
    state = apply(state, { type: 'selectKiller', position: 4, killerPlayerId: 'p1' });

    // Player 3 dies to 21 commander damage from player 1 at t=200
    state = apply(
      state,
      { type: 'commanderDamageChange', position: 3, fromPosition: 1, delta: 5, now: 150 },
      { type: 'commanderDamageChange', position: 3, fromPosition: 1, delta: 5, now: 160 },
      { type: 'commanderDamageChange', position: 3, fromPosition: 1, delta: 5, now: 170 },
      { type: 'commanderDamageChange', position: 3, fromPosition: 1, delta: 5, now: 180 },
      { type: 'commanderDamageChange', position: 3, fromPosition: 1, delta: 1, now: 200 },
    );
    expect(state.playerStates[3]).toMatchObject({ eliminated: true, eliminatedAt: 200, life: 19 });
    state = apply(state, { type: 'selectKiller', position: 3, killerPlayerId: 'p1' });

    // Player 2 scoops at t=300 (life hits 0 then confirmed as a scoop)
    state = apply(
      state,
      { type: 'lifeChange', position: 2, delta: -40, now: 300 },
    );
    expect(getWinnerPosition(state)).toBeNull(); // unconfirmed
    state = apply(state, { type: 'selectScoop', position: 2 });

    expect(getAlivePositions(state)).toEqual([1]);
    expect(getWinnerPosition(state)).toBe(1);

    const final = gameReducer(state, { type: 'setElapsedSeconds', seconds: 1800 });
    expect(final.elapsedSeconds).toBe(1800);
    expect(final.firstPlayerPosition).toBe(2);
    expect([2, 3, 4].map(p => final.playerStates[p].eliminatedAt)).toEqual([300, 200, 100]);
  });
});

describe('the seat menu', () => {
  it('counts counters up and never below 0, one seat at a time', () => {
    const state = apply(
      game(),
      { type: 'counterChange', position: 2, counter: 'energy', delta: 3, now: 1 },
      { type: 'counterChange', position: 2, counter: 'energy', delta: -5, now: 2 },
      { type: 'counterChange', position: 3, counter: 'experience', delta: 2, now: 3 },
    );
    expect(counterOf(state.playerStates[2], 'energy')).toBe(0);
    expect(counterOf(state.playerStates[3], 'experience')).toBe(2);
    expect(counterOf(state.playerStates[1], 'poison')).toBe(0);
    expect(state.playerStates[2].eliminated).toBe(false);
  });

  it('puts a player out at ten poison, as 0 life does, and a revive takes it back to nine', () => {
    const out = apply(game(), { type: 'counterChange', position: 2, counter: 'poison', delta: 10, now: 50 });
    expect(out.playerStates[2]).toMatchObject({ eliminated: true, eliminatedAt: 50, eliminationConfirmed: false });
    // Life moving does not bring them back
    const stillOut = apply(out, { type: 'lifeChange', position: 2, delta: 5, now: 60 });
    expect(stillOut.playerStates[2].eliminated).toBe(true);
    const revived = apply(out, { type: 'revive', position: 2 });
    expect(revived.playerStates[2]).toMatchObject({ eliminated: false, revived: true });
    expect(counterOf(revived.playerStates[2], 'poison')).toBe(9);
    expect(apply(revived, { type: 'counterChange', position: 2, counter: 'poison', delta: 1, now: 70 }).playerStates[2].eliminated).toBe(true);
  });

  it('brings a poisoned player back when the poison comes off before anyone is asked, unless something else has them out', () => {
    const out = apply(game(), { type: 'counterChange', position: 2, counter: 'poison', delta: 10, now: 50 });
    expect(apply(out, { type: 'counterChange', position: 2, counter: 'poison', delta: -1, now: 60 }).playerStates[2]).toMatchObject({ eliminated: false, eliminatedAt: null });
    const dead = apply(game(), { type: 'lifeChange', position: 2, delta: -40, now: 10 }, { type: 'counterChange', position: 2, counter: 'poison', delta: 10, now: 20 });
    expect(apply(dead, { type: 'counterChange', position: 2, counter: 'poison', delta: -1, now: 30 }).playerStates[2].eliminated).toBe(true);
  });

  it('hands the Monarch and the Initiative to one seat, and back to nobody on a second tap', () => {
    const state = apply(
      game(),
      { type: 'toggleHolder', holder: 'monarch', position: 1 },
      { type: 'toggleHolder', holder: 'monarch', position: 3 },
      { type: 'toggleHolder', holder: 'initiative', position: 2 },
    );
    expect(state.monarch).toBe(3);
    expect(state.initiative).toBe(2);
    expect(apply(state, { type: 'toggleHolder', holder: 'monarch', position: 3 }).monarch).toBeNull();
  });

  it('concedes straight to a scoop, and ends the game when one player is left', () => {
    const state = apply(
      game(40, [1, 2, 3]),
      { type: 'concede', position: 1, now: 10 },
      { type: 'concede', position: 3, now: 20 },
    );
    expect(state.playerStates[1]).toMatchObject({ eliminated: true, eliminatedAt: 10, eliminationType: 'scoop', eliminationConfirmed: true });
    expect(getWinnerPosition(state)).toBe(2);
    // A player already out can't concede
    expect(apply(state, { type: 'concede', position: 1, now: 30 })).toBe(state);
  });

  it('marks an alternative win once', () => {
    const state = apply(game(), { type: 'altWin' });
    expect(state.altWin).toBe(true);
    expect(gameReducer(state, { type: 'altWin' })).toBe(state);
  });
});
