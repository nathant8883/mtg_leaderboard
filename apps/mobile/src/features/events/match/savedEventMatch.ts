/**
 * The in-progress event match, saved on every change so it can be resumed
 * (web keeps it in localStorage `mtg_event_match_<event>_<pod>` with the
 * `mtg_active_event_match` pointer; one record does both jobs here).
 */
import type { EventResponse } from '@podpal/api-client';
import type { MatchState } from '@podpal/core';

import { deserializeMatchState } from '@/features/tracker/matchState';

export interface SavedEventMatch {
  eventId: string;
  eventName: string;
  podIndex: number;
  round: number;
  matchState: MatchState;
  isAltWin: boolean;
  savedAt: number;
}

/** Saved games older than this aren't offered (web's rule) */
export const RESUME_MAX_AGE_MS = 24 * 60 * 60 * 1000;

export function serializeSavedEventMatch(saved: SavedEventMatch): string {
  return JSON.stringify(saved);
}

export function deserializeSavedEventMatch(raw: string | null): SavedEventMatch | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<SavedEventMatch> | null;
    if (
      !parsed ||
      typeof parsed.eventId !== 'string' ||
      typeof parsed.podIndex !== 'number' ||
      typeof parsed.round !== 'number' ||
      typeof parsed.savedAt !== 'number'
    ) {
      return null;
    }
    const matchState = deserializeMatchState(JSON.stringify(parsed.matchState ?? null));
    if (!matchState) return null;
    return {
      eventId: parsed.eventId,
      eventName: typeof parsed.eventName === 'string' ? parsed.eventName : '',
      podIndex: parsed.podIndex,
      round: parsed.round,
      matchState,
      isAltWin: parsed.isAltWin === true,
      savedAt: parsed.savedAt,
    };
  } catch {
    return null;
  }
}

/** Fresh enough to offer at all, before the event has loaded */
export function isRecent(saved: Pick<SavedEventMatch, 'savedAt'>, now: number): boolean {
  return now - saved.savedAt < RESUME_MAX_AGE_MS;
}

/**
 * The saved game still belongs to this table: same event, same (current)
 * round, the event still live and the table not yet completed. A table
 * still "pending" counts: start-match may not have reached the server.
 */
export function isResumable(
  saved: SavedEventMatch,
  event: Pick<EventResponse, 'id' | 'status' | 'current_round' | 'rounds'>,
  podIndex: number,
  now: number,
): boolean {
  if (saved.eventId !== event.id || saved.podIndex !== podIndex) return false;
  if (event.status !== 'active' || saved.round !== event.current_round) return false;
  if (!isRecent(saved, now)) return false;
  const pod = event.rounds.find((r) => r.round_number === event.current_round)?.pods.find((p) => p.pod_index === podIndex);
  return !!pod && pod.match_status !== 'completed';
}
