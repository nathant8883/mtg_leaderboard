/**
 * Pure MatchState transitions for the tracker flow (setup -> assignment ->
 * game -> winner) and its JSON round-trip for the saved in-progress game.
 * In-game changes go through @podpal/core's gameReducer; this only covers the
 * steps around it, mirroring web's MatchTracker page.
 */
import {
  createInitialGameState,
  DEFAULT_FACING,
  getFacing,
  seatSlotCount,
  tableSlots,
  type ActiveGameState,
  type Facing,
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
    facing: DEFAULT_FACING,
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

/**
 * Quick play: numbered local guests, straight into the game. They sit in
 * positions 1..playerCount of the table for `facing` (the state's own when
 * left out; a game saved before Facing reads as across).
 */
export function startQuickPlay(
  state: MatchState,
  playerCount: number,
  startingLife: number,
  now: Date,
  facing: Facing = getFacing(state),
): MatchState {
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
    facing,
    startingLife,
    currentStep: 'game',
    gameState: createInitialGameState(players.map((p) => p.position), startingLife, now),
    winnerPosition: undefined,
    isQuickPlay: true,
  };
}

/**
 * Normal mode: every slot of the table for `facing`, empty, for assignment.
 * Facing across or one way, odd counts get an extra slot so players can
 * choose where to sit; facing outward every slot is a seat. Slots already
 * filled (e.g. after Back) are kept when the table is the same one: the same
 * slots, facing the same way.
 */
export function startAssignment(
  state: MatchState,
  playerCount: number,
  startingLife: number,
  facing: Facing = getFacing(state),
): MatchState {
  const totalSlots = seatSlotCount(playerCount, facing);
  const keep = state.players.length === totalSlots && getFacing(state) === facing;
  const players = Array.from({ length: totalSlots }, (_, i) =>
    keep ? state.players[i] : emptySlot(i + 1),
  );
  return {
    ...state,
    playerCount,
    players,
    layout: 'table',
    facing,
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
 * empty slot of an odd count removed, so rebuild the whole table for its
 * facing around them.
 */
export function playAgain(state: MatchState): MatchState {
  const slots = tableSlots(state.playerCount, getFacing(state), state.players);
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
