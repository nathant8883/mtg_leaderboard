/**
 * The live game state an event match pushes for the TV view (PUT game-state),
 * as web's EventMatchTracker builds it: seat-keyed state re-keyed by player id.
 */
import type { UpdateGameStateRequest } from '@podpal/api-client';
import type { ActiveGameState, PlayerSlot } from '@podpal/core';

/** Ordinary changes are debounced this long; eliminations go out at once */
export const LIVE_PUSH_DEBOUNCE_MS = 1500;

export function buildLiveGameState(players: readonly PlayerSlot[], gameState: ActiveGameState): UpdateGameStateRequest {
  const playerStates: NonNullable<UpdateGameStateRequest['player_states']> = {};
  for (const player of players) {
    if (!player.playerId) continue;
    const state = gameState.playerStates[player.position];
    if (!state) continue;
    playerStates[player.playerId] = {
      life: state.life,
      eliminated: state.eliminated,
      eliminated_by_player_id: state.eliminatedByPlayerId ?? null,
      elimination_type: state.eliminationType ?? null,
    };
  }
  return { elapsed_seconds: gameState.elapsedSeconds, player_states: playerStates };
}

export function eliminationCount(gameState: ActiveGameState): number {
  return Object.values(gameState.playerStates).filter((s) => s.eliminated).length;
}

/** Push now (a new elimination) or after the debounce */
export function pushDelay(previousEliminations: number, gameState: ActiveGameState): number {
  return eliminationCount(gameState) > previousEliminations ? 0 : LIVE_PUSH_DEBOUNCE_MS;
}
