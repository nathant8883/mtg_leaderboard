import { bankTurn } from '../game/turns';
import type { ActiveGameState, PlayerSlot } from '../types/game';
import type { CreateMatchRequest, EliminationDetail, PlayerDeckPair } from '../types/match';
import { toLocalDateString } from '../utils/localDate';

export interface BuildMatchRequestOptions {
  /**
   * Send `borrowed_from_player_id` on pairs for borrowed decks. The regular match
   * tracker does; the event match tracker historically never did. Default true.
   */
  includeBorrowedDecks?: boolean;
  /** Now (ms), for a turn clock still running. Default Date.now(). */
  now?: number;
}

/**
 * Turn a finished game into a CreateMatchRequest.
 *
 * Guests (no playerId or deckId) are left out. The caller is responsible for
 * validating that the winner is a registered player with a deck.
 *
 * Placements: winner = 1, then eliminated players by `eliminatedAt`, most recent
 * first. Placement is index-in-sorted-list + 2, so if the winner was themselves
 * eliminated (picked via End Game) their slot in the list is skipped rather than
 * renumbered. After an alternative win everyone still in shares 2nd and those
 * already out follow from 3rd (see `winnerPlacings`).
 */
export function buildMatchRequest(
  players: PlayerSlot[],
  gameState: ActiveGameState,
  winner: PlayerSlot & { playerId: string; deckId: string },
  options: BuildMatchRequestOptions = {},
): CreateMatchRequest {
  const { includeBorrowedDecks = true } = options;

  const playerDeckPairs: PlayerDeckPair[] = players
    .filter(p => p.playerId && p.deckId) // Only registered players
    .map(p => ({
      player_id: p.playerId!,
      deck_id: p.deckId!,
      ...(includeBorrowedDecks && p.borrowedFromPlayerId ? { borrowed_from_player_id: p.borrowedFromPlayerId } : {}),
      ...(gameState.altWin && p.playerId === winner.playerId ? { is_alt_win: true } : {}),
    }));

  // Use the game start time as match date (format as YYYY-MM-DD)
  const matchDate = toLocalDateString(gameState.startTime);

  // Map first player position to index in playerDeckPairs array
  let firstPlayerPosition: number | undefined;
  if (gameState.firstPlayerPosition !== undefined) {
    const firstPlayer = players.find(p => p.position === gameState.firstPlayerPosition);
    if (firstPlayer && firstPlayer.playerId) {
      const idx = playerDeckPairs.findIndex(p => p.player_id === firstPlayer.playerId);
      // findIndex returns -1 when the first player isn't in playerDeckPairs
      // (e.g. borrowed deck / guest). Leave it undefined rather than sending
      // -1, which the backend rejects.
      firstPlayerPosition = idx >= 0 ? idx : undefined;
    }
  }

  const eliminationOrders: Record<string, number> = {};
  const playerStates = gameState.playerStates;

  // Eliminated players sorted by timestamp descending (most recent first = better placement)
  const eliminatedWithTimestamps = players
    .filter(p => p.playerId && playerStates[p.position]?.eliminated && playerStates[p.position]?.eliminatedAt)
    .map(p => ({ playerId: p.playerId!, eliminatedAt: playerStates[p.position].eliminatedAt! }))
    .sort((a, b) => b.eliminatedAt - a.eliminatedAt);

  eliminationOrders[winner.playerId] = 1;

  // An alternative win: everyone still in shares 2nd, and those already out follow from 3rd
  const stillIn = gameState.altWin
    ? players.filter(p => p.playerId && p.playerId !== winner.playerId && playerStates[p.position] && !playerStates[p.position].eliminated)
    : [];
  stillIn.forEach(p => {
    eliminationOrders[p.playerId!] = 2;
  });
  const firstOutPlace = stillIn.length > 0 ? 3 : 2;

  eliminatedWithTimestamps
    .filter(player => !(stillIn.length > 0 && player.playerId === winner.playerId))
    .forEach((player, idx) => {
      if (player.playerId !== winner.playerId) {
        eliminationOrders[player.playerId] = idx + firstOutPlace; // 2nd, 3rd, 4th...
      }
    });

  // Elimination details (who killed whom / scoops), only for confirmed eliminations
  const eliminationDetails: Record<string, EliminationDetail> = {};
  for (const player of players) {
    if (!player.playerId) continue; // Skip guests
    const state = playerStates[player.position];
    if (state?.eliminationConfirmed && state.eliminationType) {
      eliminationDetails[player.playerId] = {
        eliminated_by_player_id: state.eliminatedByPlayerId || undefined,
        elimination_type: state.eliminationType,
      };
    }
  }

  // Turn timers: each registered player's time and turns, the running turn counted to now
  let turnTimes: CreateMatchRequest['turn_times'];
  if (gameState.turnClock) {
    const clock = bankTurn(gameState.turnClock, options.now ?? Date.now());
    turnTimes = {};
    for (const player of players) {
      if (!player.playerId || !player.deckId || !(player.position in gameState.playerStates)) continue;
      turnTimes[player.playerId] = { seconds: Math.round((clock.spent[player.position] ?? 0) / 1000), turns: clock.turns[player.position] ?? 0 };
    }
  }

  // When the game started: places it in the pod's game night. A restored game can carry the time as a string
  const started = new Date(gameState.startTime);
  const startedAt = Number.isNaN(started.getTime()) ? undefined : started.toISOString();

  return {
    player_deck_pairs: playerDeckPairs,
    winner_player_id: winner.playerId,
    winner_deck_id: winner.deckId,
    match_date: matchDate,
    duration_seconds: gameState.elapsedSeconds,
    first_player_position: firstPlayerPosition,
    elimination_orders: Object.keys(eliminationOrders).length > 0 ? eliminationOrders : undefined,
    elimination_details: Object.keys(eliminationDetails).length > 0 ? eliminationDetails : undefined,
    started_at: startedAt,
    ...(turnTimes ? { turn_times: turnTimes } : {}),
  };
}

/** Narrow a slot to a registered player with a deck (the only kind that can win a saved match) */
export function isRegisteredWithDeck(
  player: PlayerSlot | undefined,
): player is PlayerSlot & { playerId: string; deckId: string } {
  return !!player && !!player.playerId && !!player.deckId;
}
