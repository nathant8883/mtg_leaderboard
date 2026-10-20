/**
 * Which cinematic to play when an event is seen again. Web's TV view plays
 * them on live transitions; the phone plays them the next time the dashboard
 * shows an event that moved on since this device last saw it.
 */
import type { EventResponse } from '@podpal/api-client';

export type CinematicKind = 'shuffle' | 'opening' | 'reseed' | 'closing';

/** What this device last saw of an event */
export interface SeenEventState {
  status: EventResponse['status'];
  round: number;
}

export function seenState(event: Pick<EventResponse, 'status' | 'current_round'>): SeenEventState {
  return { status: event.status, round: event.current_round };
}

/**
 * setup -> active plays the opening, a later round the reseed, active ->
 * completed the closing. Nothing on a first sighting (no surprise replays of
 * old events) or when nothing changed.
 */
export function pickCinematic(
  seen: SeenEventState | null,
  event: Pick<EventResponse, 'status' | 'current_round' | 'rounds'>,
): CinematicKind | null {
  if (!seen) return null;
  if (seen.status === 'setup' && event.status === 'active') {
    return event.rounds.some((r) => r.round_number === 1 && r.pods.length > 0) ? 'opening' : null;
  }
  if (seen.status === 'active' && event.status === 'active' && event.current_round > seen.round && seen.round > 0) {
    return 'reseed';
  }
  if (seen.status === 'active' && event.status === 'completed') return 'closing';
  return null;
}
