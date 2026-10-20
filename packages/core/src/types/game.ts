export type LayoutType = 'table';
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
}

export interface ActiveGameState {
  startTime: Date;
  elapsedSeconds: number;
  firstPlayerPosition?: number; // Position of player who went first (for analytics)
  playerStates: Record<number, PlayerGameState>; // keyed by position
}

export interface MatchState {
  playerCount: number;
  players: PlayerSlot[];
  layout: LayoutType;
  startingLife: number;
  currentStep: StepType;
  gameState?: ActiveGameState;
  winnerPosition?: number;
  isQuickPlay?: boolean; // Quick play mode - skip assignment, no save
}
