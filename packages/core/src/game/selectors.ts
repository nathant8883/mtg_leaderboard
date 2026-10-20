import type { ActiveGameState, PlayerSlot } from '../types/game';
import { COMMANDER_DAMAGE_LETHAL } from './gameReducer';

export function isLethalCommanderDamage(damage: number): boolean {
  return damage >= COMMANDER_DAMAGE_LETHAL;
}

/** Commander damage `position` has taken from the commander at `fromPosition` */
export function getCommanderDamage(state: ActiveGameState, position: number, fromPosition: number): number {
  return state.playerStates[position].commanderDamage?.[fromPosition] || 0;
}

/** Positions of players still in the game, in ascending position order */
export function getAlivePositions(state: ActiveGameState): number[] {
  return Object.keys(state.playerStates)
    .map(Number)
    .filter((position) => !state.playerStates[position].eliminated);
}

export function getAlivePlayers(players: PlayerSlot[], state: ActiveGameState): PlayerSlot[] {
  return players.filter((p) => state.playerStates[p.position] && !state.playerStates[p.position].eliminated);
}

/** True when every eliminated player has had a killer or scoop recorded */
export function allEliminationsConfirmed(state: ActiveGameState): boolean {
  return Object.values(state.playerStates)
    .filter((p) => p.eliminated)
    .every((p) => p.eliminationConfirmed);
}

/**
 * The match ends when exactly one player remains AND every elimination has been
 * confirmed (killer selected or scoop). Returns the winner's position, or null if
 * the game isn't over yet.
 */
export function getWinnerPosition(state: ActiveGameState): number | null {
  const remaining = getAlivePositions(state);
  if (remaining.length === 1 && allEliminationsConfirmed(state)) {
    return remaining[0];
  }
  return null;
}

/**
 * Grid slots for a player count. Odd counts get an extra (blank) slot so the
 * table layout stays rectangular: 2 -> 2 (1x2), 3 -> 4 (2x2), 5 -> 6 (3x2).
 */
export function getTotalSlots(playerCount: number): number {
  return playerCount === 2 ? 2 : playerCount === 3 ? 4 : playerCount === 5 ? 6 : playerCount;
}

// Fun phrases for when a player scoops (concedes)
export const SCOOP_PHRASES = [
  "Couldn't take the heat",
  "Folded under pressure",
  "Left the table early",
  "Threw in the towel",
  "Waved the white flag",
  "Called it quits",
  "Tapped out",
  "Rage quit? Never.",
  "Strategic retreat",
  "Lived to fight another day",
];

export function getScoopPhrase(position: number): string {
  return SCOOP_PHRASES[position % SCOOP_PHRASES.length];
}

/** A kill message from the killer (or fall back to "by {name}"); '' if unknown */
export function getKillDisplay(players: PlayerSlot[], killerId: string | undefined, victimPosition?: number): string {
  if (!killerId) return '';
  const killer = players.find(p => p.playerId === killerId);
  if (!killer) return '';

  // If killer has custom kill messages, pick one based on victim position for variety
  if (killer.killMessages && killer.killMessages.length > 0) {
    const seed = killerId.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0) + (victimPosition || 0);
    const index = seed % killer.killMessages.length;
    return killer.killMessages[index];
  }

  return `by ${killer.playerName}`;
}
