import type { TurnClock } from '../game/turns';

export type LayoutType = 'table';

/**
 * Which way the seats face around the phone in the middle of the table.
 * - across: two rows facing each other
 * - outward: the two end seats turn to face the short sides
 * - oneway: everyone reads from the near side
 */
export type Facing = 'across' | 'outward' | 'oneway';

export type StepType = 'setup' | 'assignment' | 'game' | 'winner';

export interface PlayerSlot {
  position: number; // 1-6
  playerId: string | null;
  playerName: string;
  deckId: string | null;
  deckName: string;
  commanderName: string;
  commanderImageUrl: string;
  isGuest: boolean;
  killMessages?: string[];  // Custom messages displayed when this player eliminates someone
  dice?: string | null;  // The die they roll for first player (dieOf reads it); none is Standard
  borrowedFromPlayerId?: string | null;
  borrowedFromPlayerName?: string | null;
}

export type EliminationType = 'kill' | 'scoop';

export interface PlayerGameState {
  life: number;
  eliminated: boolean;
  eliminatedAt: number | null; // timestamp when eliminated (for placement order)
  revived: boolean; // player has been revived after hitting 0 life
  forceEliminated: boolean; // player was manually eliminated (cannot be revived)
  eliminatedBy?: string; // player position who eliminated them (legacy, unused)
  commanderDamage: Record<string, number>; // damage from each opponent position
  // Kill/scoop tracking
  eliminatedByPlayerId?: string; // player_id of who killed this player (null if scooped)
  eliminationType?: EliminationType; // Type of elimination
  eliminationConfirmed: boolean; // Whether elimination has been confirmed with killer selection
  /** Counters from the seat menu: none until one is used. Ten poison puts the player out. */
  counters?: Partial<Record<GameCounter, number>>;
}

/** The counters a seat keeps (the seat menu) */
export type GameCounter = 'poison' | 'energy' | 'experience';

export interface ActiveGameState {
  startTime: Date;
  elapsedSeconds: number;
  firstPlayerPosition?: number; // Position of player who went first (for analytics)
  /** Turn timers, once switched on in this game */
  turnClock?: TurnClock;
  playerStates: Record<number, PlayerGameState>; // keyed by position
  /** The seat holding the Monarch, and the Initiative: one each, or nobody */
  monarch?: number | null;
  initiative?: number | null;
  /** The game ended by an alternative win (the seat menu): its winner is saved as one */
  altWin?: boolean;
}

export interface MatchState {
  playerCount: number;
  players: PlayerSlot[];
  layout: LayoutType;
  /** Optional so games saved before Facing still load; read it with getFacing() */
  facing?: Facing;
  startingLife: number;
  currentStep: StepType;
  gameState?: ActiveGameState;
  winnerPosition?: number;
  isQuickPlay?: boolean; // Quick play mode - skip assignment, no save
}
