import type { EliminationType } from './game';

export interface PlayerDeckPair {
  player_id: string;
  deck_id: string;
  borrowed_from_player_id?: string;
  /** The winner won by an alternative win (only ever on the winner's pair) */
  is_alt_win?: boolean;
}

export interface EliminationDetail {
  eliminated_by_player_id?: string;
  elimination_type: EliminationType;
}

export interface CreateMatchRequest {
  player_deck_pairs: PlayerDeckPair[];
  winner_player_id: string;
  winner_deck_id: string;
  match_date: string;  // ISO date string (YYYY-MM-DD)
  duration_seconds?: number;
  first_player_position?: number;
  elimination_orders?: Record<string, number>;  // Maps player_id to placement (1=winner, 2=2nd, etc.)
  elimination_details?: Record<string, EliminationDetail>;
  started_at?: string;  // ISO datetime the game started (places it in the pod's game night)
  /** Maps player_id to their turns, when the turn timers were on */
  turn_times?: Record<string, { seconds: number; turns: number }>;
}

export interface MatchPlayer {
  player_id: string;
  player_name: string;
  deck_id: string;
  deck_name: string;
  deck_colors: string[];  // Deck color identity (W/U/B/R/G)
  elimination_order?: number;  // Player placement (1=winner, 2=2nd, 3=3rd, 4=4th). Undefined if only winner is known
  is_winner: boolean;
  eliminated_by_player_id?: string;  // player_id of who eliminated this player (null if scooped)
  elimination_type?: EliminationType;  // Type of elimination
  borrowed_from_player_id?: string;
  borrowed_from_player_name?: string;
  /** Time on their turns, when the live game's turn timers were on */
  turn_seconds?: number | null;
  turns?: number | null;
}

export interface Match {
  id?: string;
  players: MatchPlayer[];
  winner_player_id: string;
  winner_deck_id: string;
  match_date: string;  // ISO date string
  duration_seconds?: number;  // Game duration in seconds
  first_player_position?: number;  // Index of player who went first (0-based)
  event_id?: string;  // Links match to a tournament event
  event_round?: number;  // Which round of the event (1-based)
  notes?: string;
  created_at?: string;
}

/**
 * PendingMatch - A match that has been queued for sync but not yet confirmed by the server
 *
 * This extends the Match type with additional client-side metadata to track
 * the pending sync state and allow for undo functionality.
 */
export interface PendingMatch extends Match {
  _pending: true;           // Flag to identify pending matches
  _tempId: string;          // Client-side temporary ID (UUID)
  _canUndo: boolean;        // Whether undo is still available (5-second window)
}
