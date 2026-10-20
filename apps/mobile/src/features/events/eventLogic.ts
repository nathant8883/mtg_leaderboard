/**
 * Pure helpers for events (tournaments and drafts): grouping, standings,
 * round results and the create form's rules. Ported from web's EventsList,
 * EventCreate and EventDashboard.
 */
import type {
  EventPodAssignment,
  EventResponse,
  EventRound,
  EventStandingsEntry,
} from '@podpal/api-client';

export type EventStatus = EventResponse['status'];
export type EventType = 'tournament' | 'draft';
export type GameMode = 'commander' | 'limited';

export const isDraft = (event: Pick<EventResponse, 'event_type'>) => event.event_type === 'draft';
export const isLimited = (event: Pick<EventResponse, 'game_mode'>) => event.game_mode === 'limited';

/** Starting life for an event match: limited drafts play at 20 */
export const startingLifeFor = (event: Pick<EventResponse, 'game_mode'>) => (isLimited(event) ? 20 : 40);

// ---------------------------------------------------------------------------
// List

export interface GroupedEvents {
  active: EventResponse[];
  upcoming: EventResponse[];
  past: EventResponse[];
}

/** Live events, events still in setup, and finished or cancelled ones (API order kept: newest first) */
export function groupEvents(events: readonly EventResponse[]): GroupedEvents {
  return {
    active: events.filter((e) => e.status === 'active'),
    upcoming: events.filter((e) => e.status === 'setup'),
    past: events.filter((e) => e.status === 'completed' || e.status === 'cancelled'),
  };
}

export function eventKindLabel(event: Pick<EventResponse, 'event_type' | 'game_mode'>): string {
  if (!isDraft(event)) return 'Tournament';
  return isLimited(event) ? 'Limited Draft' : 'Commander Draft';
}

/** "Round 2/4" while live, otherwise "4 rounds" */
export function roundsLabel(event: Pick<EventResponse, 'status' | 'current_round' | 'round_count'>): string {
  if (event.status === 'active') return `Round ${event.current_round}/${event.round_count}`;
  return event.round_count === 1 ? '1 round' : `${event.round_count} rounds`;
}

/** The API sends a date (YYYY-MM-DD); show it without a timezone shift */
export function formatEventDate(date: string): string {
  const [y, m, d] = date.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return date;
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

// ---------------------------------------------------------------------------
// Create

export const TOURNAMENT_PLAYER_COUNTS = [4, 8, 12] as const;
export const MIN_ROUNDS = 1;
export const MAX_ROUNDS = 10;
export const MAX_SETS = 4;

export function isValidPlayerCount(type: EventType, count: number): boolean {
  if (type === 'draft') return count >= 4 && count <= 12 && count % 2 === 0;
  return (TOURNAMENT_PLAYER_COUNTS as readonly number[]).includes(count);
}

/** The count the selection is heading for: next even count for drafts, next of 4/8/12 for tournaments */
export function targetPlayerCount(type: EventType, count: number): number {
  if (type === 'draft') return Math.min(12, Math.max(4, count % 2 === 0 ? count : count + 1));
  return TOURNAMENT_PLAYER_COUNTS.find((valid) => valid >= count) ?? 12;
}

export function clampRounds(rounds: number): number {
  if (!Number.isFinite(rounds)) return MIN_ROUNDS;
  return Math.max(MIN_ROUNDS, Math.min(MAX_ROUNDS, Math.round(rounds)));
}

export function canCreateEvent(input: { name: string; type: EventType; playerCount: number; rounds: number }): boolean {
  return (
    input.name.trim().length > 0 &&
    isValidPlayerCount(input.type, input.playerCount) &&
    input.rounds >= MIN_ROUNDS &&
    input.rounds <= MAX_ROUNDS
  );
}

// ---------------------------------------------------------------------------
// Dashboard

export function playerName(event: Pick<EventResponse, 'players'>, playerId: string): string {
  return event.players.find((p) => p.player_id === playerId)?.player_name ?? 'Unknown';
}

export function playerAvatar(event: Pick<EventResponse, 'players'>, playerId: string): string | null {
  return event.players.find((p) => p.player_id === playerId)?.avatar ?? null;
}

/** "Pod 1" for tournaments, "Match 1" for drafts' 1v1 pairings */
export function tableLabel(event: Pick<EventResponse, 'event_type'>, podIndex: number): string {
  return `${isDraft(event) ? 'Match' : 'Pod'} ${podIndex + 1}`;
}

/** Highest points first (stable for ties, as on web) */
export function sortStandings(standings: readonly EventStandingsEntry[]): EventStandingsEntry[] {
  return [...standings].sort((a, b) => b.total_points - a.total_points);
}

/** Draft record: wins and losses over the rounds played */
export function recordLabel(entry: Pick<EventStandingsEntry, 'wins' | 'round_points'>): string {
  return `${entry.wins}-${entry.round_points.length - entry.wins}`;
}

export function currentRound(event: Pick<EventResponse, 'rounds' | 'current_round'>): EventRound | undefined {
  return event.rounds.find((r) => r.round_number === event.current_round);
}

export function findPod(
  event: Pick<EventResponse, 'rounds' | 'current_round'>,
  podIndex: number,
): EventPodAssignment | undefined {
  return currentRound(event)?.pods.find((p) => p.pod_index === podIndex);
}

/** Points a player scored in the current round, or null before they've played it */
export function roundDelta(event: Pick<EventResponse, 'rounds' | 'current_round'>, playerId: string): number | null {
  const result = currentRound(event)?.results.find((r) => r.player_id === playerId);
  return result ? result.total : null;
}

/** Winner of a completed table: the player with the most points from it */
export function podWinner(round: EventRound, pod: EventPodAssignment): { playerId: string; points: number } | null {
  if (pod.match_status !== 'completed') return null;
  const results = round.results.filter((r) => pod.player_ids.includes(r.player_id));
  if (results.length === 0) return null;
  const best = results.reduce((top, r) => (r.total > top.total ? r : top), results[0]);
  return { playerId: best.player_id, points: best.total };
}

export function pointsInRound(round: EventRound, playerId: string): number | null {
  const result = round.results.find((r) => r.player_id === playerId);
  return result ? result.total : null;
}

export function allPodsCompleted(event: Pick<EventResponse, 'rounds' | 'current_round'>): boolean {
  const round = currentRound(event);
  return !!round && round.pods.length > 0 && round.pods.every((p) => p.match_status === 'completed');
}

export function hasMatchInProgress(event: Pick<EventResponse, 'status' | 'rounds' | 'current_round'>): boolean {
  if (event.status !== 'active') return false;
  return currentRound(event)?.pods.some((p) => p.match_status === 'in_progress') ?? false;
}

/** What the organizer can do next with an active event */
export type OrganizerStep = 'advance' | 'complete' | 'waiting';

export function organizerStep(event: Pick<EventResponse, 'rounds' | 'current_round' | 'round_count'>): OrganizerStep {
  if (!allPodsCompleted(event)) return 'waiting';
  return event.current_round >= event.round_count ? 'complete' : 'advance';
}

export function isParticipant(event: Pick<EventResponse, 'players'>, playerId: string | undefined): boolean {
  return !!playerId && event.players.some((p) => p.player_id === playerId);
}

/** The current round's table the player sits at, if any */
export function myPod(
  event: Pick<EventResponse, 'rounds' | 'current_round'>,
  playerId: string | undefined,
): EventPodAssignment | undefined {
  if (!playerId) return undefined;
  return currentRound(event)?.pods.find((p) => p.player_ids.includes(playerId));
}

/**
 * Standings as they were before a round's points were added: subtract each
 * player's points for that round. Feeds the reseed/closing rank shifts.
 */
export function standingsBeforeRound(
  standings: readonly EventStandingsEntry[],
  roundNumber: number,
): EventStandingsEntry[] {
  return standings.map((entry) => {
    const points = entry.round_points[roundNumber - 1] ?? 0;
    return {
      ...entry,
      total_points: entry.total_points - points,
      round_points: entry.round_points.slice(0, roundNumber - 1),
    };
  });
}

/** Rank change per player between two standings (positive = moved up) */
export function rankDeltas(
  previous: readonly EventStandingsEntry[],
  next: readonly EventStandingsEntry[],
): Record<string, number> {
  const before = sortStandings(previous).map((s) => s.player_id);
  const after = sortStandings(next).map((s) => s.player_id);
  const deltas: Record<string, number> = {};
  after.forEach((id, newIdx) => {
    const oldIdx = before.indexOf(id);
    if (oldIdx >= 0) deltas[id] = oldIdx - newIdx;
  });
  return deltas;
}

/** The player who moved furthest (either way), or null when nobody moved */
export function topMover(deltas: Record<string, number>): string | null {
  let best: string | null = null;
  let max = 0;
  for (const [id, delta] of Object.entries(deltas)) {
    if (Math.abs(delta) > max) {
      max = Math.abs(delta);
      best = id;
    }
  }
  return best;
}

/** The web live (TV) view of an event, on the same origin as the API */
export function liveViewUrl(apiUrl: string, eventId: string): string {
  return `${apiUrl.replace(/\/+$/, '')}/event/${encodeURIComponent(eventId)}/live`;
}

/** Draft decks aren't in the deck collection; the API takes "draft-<playerId>" */
export const draftDeckId = (playerId: string) => `draft-${playerId}`;

/**
 * Start can fail with 409 and a structured detail naming players already in
 * another live event: `{ detail: { message, conflicts: [{ player_name, event_name }] } }`.
 */
export function startConflictMessage(error: unknown): string | null {
  const detail = (error as { detail?: unknown } | null | undefined)?.detail;
  if (!detail || typeof detail !== 'object' || Array.isArray(detail)) return null;
  const { message, conflicts } = detail as { message?: unknown; conflicts?: unknown };
  if (Array.isArray(conflicts) && conflicts.length > 0) {
    const lines = conflicts
      .map((c) => c as { player_name?: unknown; event_name?: unknown })
      .filter((c) => typeof c.player_name === 'string' && typeof c.event_name === 'string')
      .map((c) => `${c.player_name} is in "${c.event_name}"`);
    if (lines.length) return lines.join('\n');
  }
  return typeof message === 'string' ? message : null;
}
