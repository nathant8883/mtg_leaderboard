import type { ActiveGameState, GameCounter, PlayerGameState } from '../types/game';
import { bankTurn, nextTurn } from './turns';

/** Commander damage from a single opponent at or above this is lethal */
export const COMMANDER_DAMAGE_LETHAL = 21;

/** Poison counters at or above this put a player out, the same as 0 life */
export const POISON_LETHAL = 10;

/** A seat's count of a counter (0 when it has never been used) */
export function counterOf(state: PlayerGameState | undefined, counter: GameCounter): number {
  return state?.counters?.[counter] ?? 0;
}

function poisoned(state: PlayerGameState): boolean {
  return counterOf(state, 'poison') >= POISON_LETHAL;
}

/**
 * Every transition of the in-game state. Actions that stamp `eliminatedAt`
 * carry `now` so the reducer stays pure; callers pass `Date.now()`.
 */
export type GameAction =
  | { type: 'lifeChange'; position: number; delta: number; now: number }
  | {
      type: 'commanderDamageChange';
      /** The player receiving the damage */
      position: number;
      /** The opponent whose commander dealt it */
      fromPosition: number;
      delta: number;
      now: number;
    }
  | { type: 'revive'; position: number }
  | { type: 'selectKiller'; position: number; killerPlayerId: string }
  | { type: 'selectScoop'; position: number }
  | { type: 'forceEliminate'; position: number; now: number }
  | { type: 'setFirstPlayer'; position: number }
  | { type: 'clearFirstPlayer' }
  | { type: 'setElapsedSeconds'; seconds: number }
  /** Turn timers on: `order` is the seats clockwise (turnOrder()). The first turn is whoever went first. */
  | { type: 'turnTimersOn'; order: number[]; now: number }
  | { type: 'turnTimersOff'; now: number }
  /** The centre button: the turn passes clockwise to the next player still in */
  | { type: 'passTurn'; now: number }
  /** A seat's clock tapped: it is that seat's turn after all, running turn and all */
  | { type: 'handTurn'; position: number; now: number }
  /** The seat menu: a counter up or down (never below 0). Ten poison puts the player out. */
  | { type: 'counterChange'; position: number; counter: GameCounter; delta: number; now: number }
  /** The Monarch or the Initiative to this seat, or back to nobody if it holds it already */
  | { type: 'toggleHolder'; holder: 'monarch' | 'initiative'; position: number }
  /** The seat menu's Concede: out at once as a scoop */
  | { type: 'concede'; position: number; now: number }
  /** The seat menu's Alt win: the game ends with this seat the winner (the caller ends it) */
  | { type: 'altWin' };

export function createPlayerGameState(startingLife: number): PlayerGameState {
  return {
    life: startingLife,
    eliminated: false,
    eliminatedAt: null,
    revived: false,
    forceEliminated: false,
    commanderDamage: {},
    eliminationConfirmed: false,
  };
}

/** Fresh game state for the given seat positions */
export function createInitialGameState(
  positions: number[],
  startingLife: number,
  startTime: Date,
): ActiveGameState {
  const gameState: ActiveGameState = {
    startTime,
    elapsedSeconds: 0,
    playerStates: {},
  };
  positions.forEach((position) => {
    gameState.playerStates[position] = createPlayerGameState(startingLife);
  });
  return gameState;
}

function updatePlayer(
  state: ActiveGameState,
  position: number,
  changes: Partial<PlayerGameState>,
): ActiveGameState {
  return {
    ...state,
    playerStates: {
      ...state.playerStates,
      [position]: {
        ...state.playerStates[position],
        ...changes,
      },
    },
  };
}

export function gameReducer(state: ActiveGameState, action: GameAction): ActiveGameState {
  switch (action.type) {
    case 'lifeChange': {
      const playerState = state.playerStates[action.position];
      const currentLife = playerState.life;

      // Allow negative life if player is revived, otherwise minimum is 0
      const newLife = playerState.revived
        ? currentLife + action.delta
        : Math.max(0, currentLife + action.delta);

      // Only auto-eliminate if not revived and life reaches 0 (ten poison keeps them out regardless)
      const shouldEliminate = (!playerState.revived && newLife <= 0) || poisoned(playerState);

      return updatePlayer(state, action.position, {
        life: newLife,
        eliminated: shouldEliminate,
        eliminatedAt: shouldEliminate ? action.now : playerState.eliminatedAt,
      });
    }

    case 'commanderDamageChange': {
      const playerState = state.playerStates[action.position];
      const currentDamage = playerState.commanderDamage?.[action.fromPosition] || 0;
      const newDamage = Math.max(0, currentDamage + action.delta);

      // Commander damage is still damage: life moves by the change that actually
      // applied (a decrement at 0 damage changes nothing)
      const actualDamageDelta = newDamage - currentDamage;
      const newLife = playerState.revived
        ? playerState.life - actualDamageDelta
        : Math.max(0, playerState.life - actualDamageDelta);

      // 21+ from this opponent eliminates even a revived player; life <= 0 only
      // eliminates if not revived. Note this also *un*-eliminates when neither holds
      // (e.g. undoing the hit that took a player to 21).
      const shouldEliminate =
        newDamage >= COMMANDER_DAMAGE_LETHAL || (!playerState.revived && newLife <= 0) || poisoned(playerState);

      return updatePlayer(state, action.position, {
        life: newLife,
        commanderDamage: {
          ...(playerState.commanderDamage || {}),
          [action.fromPosition]: newDamage,
        },
        eliminated: shouldEliminate,
        eliminatedAt: shouldEliminate ? action.now : playerState.eliminatedAt,
      });
    }

    case 'revive': {
      const playerState = state.playerStates[action.position];
      // Can't revive if force eliminated
      if (playerState.forceEliminated) return state;

      // Life and commander damage are kept as-is; ten poison goes back to nine
      return updatePlayer(state, action.position, {
        ...(poisoned(playerState) ? { counters: { ...playerState.counters, poison: POISON_LETHAL - 1 } } : {}),
        eliminated: false,
        eliminatedAt: null,
        revived: true,
        eliminatedByPlayerId: undefined,
        eliminationType: undefined,
        eliminationConfirmed: false,
      });
    }

    case 'selectKiller':
      return updatePlayer(state, action.position, {
        eliminatedByPlayerId: action.killerPlayerId,
        eliminationType: 'kill',
        eliminationConfirmed: true,
      });

    case 'selectScoop':
      return updatePlayer(state, action.position, {
        eliminatedByPlayerId: undefined,
        eliminationType: 'scoop',
        eliminationConfirmed: true,
      });

    case 'forceEliminate':
      return updatePlayer(state, action.position, {
        eliminated: true,
        eliminatedAt: action.now,
        forceEliminated: true,
      });

    case 'setFirstPlayer':
      return { ...state, firstPlayerPosition: action.position };

    case 'clearFirstPlayer':
      return { ...state, firstPlayerPosition: undefined };

    case 'setElapsedSeconds':
      return { ...state, elapsedSeconds: action.seconds };

    case 'turnTimersOn': {
      const clock = state.turnClock;
      if (clock?.on) return state;
      if (clock?.active != null) return { ...state, turnClock: { ...clock, on: true, since: action.now } };
      const isOut = (position: number) => state.playerStates[position]?.eliminated ?? true;
      const first =
        state.firstPlayerPosition != null && action.order.includes(state.firstPlayerPosition) && !isOut(state.firstPlayerPosition)
          ? state.firstPlayerPosition
          : action.order.find((position) => !isOut(position));
      if (first == null) return state;
      return {
        ...state,
        turnClock: { on: true, order: action.order, active: first, since: action.now, spent: clock?.spent ?? {}, turns: { ...clock?.turns, [first]: (clock?.turns[first] ?? 0) + 1 } },
      };
    }

    case 'turnTimersOff': {
      const clock = state.turnClock;
      if (!clock?.on) return state;
      return { ...state, turnClock: { ...bankTurn(clock, action.now), on: false, since: null } };
    }

    case 'passTurn': {
      const clock = state.turnClock;
      if (!clock?.on || clock.active == null) return state;
      const next = nextTurn(clock.order, clock.active, (position) => state.playerStates[position]?.eliminated ?? true);
      const banked = bankTurn(clock, action.now);
      return { ...state, turnClock: { ...banked, active: next, since: action.now, turns: { ...banked.turns, [next]: (banked.turns[next] ?? 0) + 1 } } };
    }

    case 'handTurn': {
      const clock = state.turnClock;
      if (!clock?.on || clock.active == null || clock.active === action.position || clock.since == null) return state;
      // The running turn was this seat's all along: its time and its count move over
      const from = clock.active;
      const running = Math.max(0, action.now - clock.since);
      return {
        ...state,
        turnClock: {
          ...clock,
          active: action.position,
          since: action.now,
          spent: { ...clock.spent, [action.position]: (clock.spent[action.position] ?? 0) + running },
          turns: { ...clock.turns, [from]: Math.max(0, (clock.turns[from] ?? 0) - 1), [action.position]: (clock.turns[action.position] ?? 0) + 1 },
        },
      };
    }

    case 'counterChange': {
      const playerState = state.playerStates[action.position];
      if (!playerState) return state;
      const before = counterOf(playerState, action.counter);
      const after = Math.max(0, before + action.delta);
      if (after === before) return state;
      const next = { ...playerState, counters: { ...playerState.counters, [action.counter]: after } };
      if (action.counter !== 'poison') return updatePlayer(state, action.position, { counters: next.counters });
      // Poison: ten puts them out, as 0 life does; taking it back below ten brings them back while
      // nothing else has them out and no one has been asked who took them out
      if (poisoned(next)) {
        return updatePlayer(state, action.position, {
          counters: next.counters,
          eliminated: true,
          eliminatedAt: playerState.eliminated ? playerState.eliminatedAt : action.now,
        });
      }
      const stillOut =
        playerState.forceEliminated ||
        playerState.eliminationConfirmed ||
        (!playerState.revived && playerState.life <= 0) ||
        Object.values(playerState.commanderDamage ?? {}).some((damage) => damage >= COMMANDER_DAMAGE_LETHAL);
      return updatePlayer(state, action.position, {
        counters: next.counters,
        ...(playerState.eliminated && !stillOut ? { eliminated: false, eliminatedAt: null } : {}),
      });
    }

    case 'toggleHolder': {
      const held = state[action.holder] === action.position;
      return { ...state, [action.holder]: held ? null : action.position };
    }

    case 'concede': {
      const playerState = state.playerStates[action.position];
      if (!playerState || playerState.eliminated) return state;
      return updatePlayer(state, action.position, {
        eliminated: true,
        eliminatedAt: action.now,
        eliminatedByPlayerId: undefined,
        eliminationType: 'scoop',
        eliminationConfirmed: true,
      });
    }

    case 'altWin':
      return state.altWin ? state : { ...state, altWin: true };
  }
}
