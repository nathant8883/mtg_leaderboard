import type { ActiveGameState, PlayerGameState } from '../types/game';

/** Commander damage from a single opponent at or above this is lethal */
export const COMMANDER_DAMAGE_LETHAL = 21;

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
  | { type: 'setElapsedSeconds'; seconds: number };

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

      // Only auto-eliminate if not revived and life reaches 0
      const shouldEliminate = !playerState.revived && newLife <= 0;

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
        newDamage >= COMMANDER_DAMAGE_LETHAL || (!playerState.revived && newLife <= 0);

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

      // Life and commander damage are kept as-is
      return updatePlayer(state, action.position, {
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
  }
}
