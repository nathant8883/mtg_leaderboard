/**
 * Table layout for the shared phone: seats in a grid, the top row rotated 180°
 * so it reads upright for the players across the table.
 *
 * 2 players (event 1v1 draft matches): one seat per row. 3 players: 2x2 with
 * one empty slot. 4: 2x2. 5 and 6: 3x2.
 */
import { getTotalSlots } from '@podpal/core';

/** Seats per row: 1 for 2 players, 2 for 3-4, 3 for 5-6 */
export function seatsPerRow(playerCount: number): number {
  if (playerCount === 2) return 1;
  return playerCount <= 4 ? 2 : 3;
}

/** Position 1 is the top row for 2 players, positions 1-2 for 3-4, positions 1-3 for 5-6 */
export function isTopRow(position: number, playerCount: number): boolean {
  return position <= seatsPerRow(playerCount);
}

/** Every slot position in grid order (top row first, left to right) */
export function slotPositions(playerCount: number): number[] {
  return Array.from({ length: getTotalSlots(playerCount) }, (_, i) => i + 1);
}

/** Slot positions split into [topRow, bottomRow] */
export function slotRows(playerCount: number): [number[], number[]] {
  const perRow = seatsPerRow(playerCount);
  const slots = slotPositions(playerCount);
  return [slots.slice(0, perRow), slots.slice(perRow)];
}

export const PLAYER_COUNTS = [3, 4, 5, 6] as const;
export const LIFE_PRESETS = [20, 30, 40] as const;
export const MIN_LIFE = 1;
export const MAX_LIFE = 200;

export function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}
