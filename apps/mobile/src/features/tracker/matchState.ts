/**
 * Pure MatchState transitions for the tracker flow (setup -> assignment ->
 * game -> winner) and its JSON round-trip for the saved in-progress game.
 * In-game changes go through @podpal/core's gameReducer; this only covers the
 * steps around it, mirroring web's MatchTracker page.
 */
import {
  createInitialGameState,
  getTotalSlots,
  type ActiveGameState,
  type MatchState,
  type PlayerSlot,
} from '@podpal/core';

export const DEFAULT_PLAYER_COUNT = 4;
export const DEFAULT_STARTING_LIFE = 40;

export function newMatchState(isQuickPlay: boolean): MatchState {
  return {
    playerCount: DEFAULT_PLAYER_COUNT,
    players: [],
    layout: 'table',
    startingLife: DEFAULT_STARTING_LIFE,
    currentStep: 'setup',
    isQuickPlay,
  };
}

export function emptySlot(position: number): PlayerSlot {
  return {
    position,
    playerId: null,
    playerName: '',
    deckId: null,
    deckName: '',
    commanderName: '',
    commanderImageUrl: '',
    isGuest: false,
  };
}

/** Quick play: numbered local guests, straight into the game */
export function startQuickPlay(state: MatchState, playerCount: number, startingLife: number, now: Date): MatchState {
  const players: PlayerSlot[] = Array.from({ length: playerCount }, (_, i) => ({
    ...emptySlot(i + 1),
    playerName: `Player ${i + 1}`,
    deckName: 'Deck',
    commanderName: 'Commander',
    isGuest: true,
  }));
  return {
    ...state,
    playerCount,
    players,
    startingLife,
    currentStep: 'game',
    gameState: createInitialGameState(players.map((p) => p.position), startingLife, now),
    winnerPosition: undefined,
    isQuickPlay: true,
  };
}

/**
 * Normal mode: empty slots for assignment. Odd counts get an extra slot so
 * players can choose where to sit. Slots already filled (e.g. after Back) are
 * kept when the slot count is unchanged.
 */
export function startAssignment(state: MatchState, playerCount: number, startingLife: number): MatchState {
  const totalSlots = getTotalSlots(playerCount);
  const keep = state.players.length === totalSlots;
  const players = Array.from({ length: totalSlots }, (_, i) =>
    keep ? state.players[i] : emptySlot(i + 1),
  );
  return {
    ...state,
    playerCount,
    players,
    layout: 'table',
    startingLife,
    currentStep: 'assignment',
    gameState: undefined,
    winnerPosition: undefined,
    isQuickPlay: false,
  };
}

/** Assignment done: drop empty slots and start the game */
export function startGame(state: MatchState, slots: PlayerSlot[], now: Date): MatchState {
  const players = slots.filter((p) => p.playerId !== null);
  return {
    ...state,
    players,
    currentStep: 'game',
    gameState: createInitialGameState(players.map((p) => p.position), state.startingLife, now),
    winnerPosition: undefined,
  };
}

export function finishGame(state: MatchState, winnerPosition: number, finalState: ActiveGameState): MatchState {
  return { ...state, gameState: finalState, currentStep: 'winner', winnerPosition };
}

/**
 * Play Again: back to assignment with the same seats. Ended games have the
 * empty slot of an odd count removed, so rebuild the full grid around them.
 */
export function playAgain(state: MatchState): MatchState {
  const slots = Array.from({ length: getTotalSlots(state.playerCount) }, (_, i) =>
    state.players.find((p) => p.position === i + 1) ?? emptySlot(i + 1),
  );
  return { ...state, players: slots, currentStep: 'assignment', gameState: undefined, winnerPosition: undefined };
}

/** Only states with players are worth saving (web's rule) */
export function shouldPersist(state: MatchState): boolean {
  return state.players.length > 0;
}

export function serializeMatchState(state: MatchState): string {
  return JSON.stringify(state);
}

/** Parse a saved match, reviving the game's start time; null if unreadable */
export function deserializeMatchState(raw: string | null): MatchState | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as MatchState;
    if (!parsed || !Array.isArray(parsed.players) || typeof parsed.currentStep !== 'string') return null;
    if (parsed.gameState?.startTime) {
      parsed.gameState.startTime = new Date(parsed.gameState.startTime);
    }
    return parsed;
  } catch {
    return null;
  }
}
