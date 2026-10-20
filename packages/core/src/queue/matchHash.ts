import type { CreateMatchRequest } from '../types/match';

/** SHA-256 of a string's UTF-8 bytes, as lowercase hex */
export interface Hasher {
  sha256Hex(input: string): Promise<string>;
}

/**
 * Deduplication window in milliseconds (5 minutes)
 * Matches with the same hash within this window are considered duplicates
 */
export const DEDUPLICATION_WINDOW_MS = 5 * 60 * 1000;

/**
 * The canonical string hashed for dedupe. Its exact shape must not change:
 * hashes stored in existing queues are compared against newly computed ones.
 */
export function canonicalMatchString(matchData: CreateMatchRequest): string {
  // Sort player/deck pairs by player_id to ensure consistent ordering
  const sortedPairs = [...matchData.player_deck_pairs].sort((a, b) =>
    a.player_id.localeCompare(b.player_id)
  );

  return JSON.stringify({
    pairs: sortedPairs,
    winner_player_id: matchData.winner_player_id,
    winner_deck_id: matchData.winner_deck_id,
    match_date: matchData.match_date,
  });
}

/**
 * Generate a deterministic hash for a match to detect duplicates
 *
 * Hash is based on:
 * - All player/deck pairs (sorted to ensure consistency)
 * - Winner player and deck IDs
 * - Match date
 *
 * This prevents duplicate submissions from:
 * - Multiple clicks on submit button
 * - Network retries
 * - User re-submitting same match within deduplication window
 *
 * @returns SHA-256 hash as hex string
 */
export async function generateMatchHash(matchData: CreateMatchRequest, hasher: Hasher): Promise<string> {
  return hasher.sha256Hex(canonicalMatchString(matchData));
}

/**
 * Check if two matches would generate the same hash
 * Useful for testing and debugging
 */
export async function matchesAreEqual(
  match1: CreateMatchRequest,
  match2: CreateMatchRequest,
  hasher: Hasher
): Promise<boolean> {
  const hash1 = await generateMatchHash(match1, hasher);
  const hash2 = await generateMatchHash(match2, hasher);
  return hash1 === hash2;
}
