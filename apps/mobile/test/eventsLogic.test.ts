import type { EventPodAssignment, EventResponse, EventRound, EventStandingsEntry } from '@podpal/api-client';
import { createInitialGameState, gameReducer, type PlayerSlot } from '@podpal/core';
import { describe, expect, it } from 'vitest';

import { pickCinematic } from '@/features/events/cinematicLogic';
import {
  canCreateEvent,
  clampRounds,
  eventKindLabel,
  groupEvents,
  isValidPlayerCount,
  liveViewUrl,
  myPod,
  organizerStep,
  podWinner,
  rankDeltas,
  recordLabel,
  roundDelta,
  roundsLabel,
  sortStandings,
  startConflictMessage,
  standingsBeforeRound,
  startingLifeFor,
  targetPlayerCount,
  topMover,
} from '@/features/events/eventLogic';
import { buildLiveGameState, eliminationCount, pushDelay } from '@/features/events/match/liveState';
import {
  deserializeSavedEventMatch,
  isResumable,
  serializeSavedEventMatch,
  type SavedEventMatch,
} from '@/features/events/match/savedEventMatch';
import { isTopRow, slotRows } from '@/features/tracker/layout';

const pod = (index: number, ids: string[], status: EventPodAssignment['match_status'] = 'pending'): EventPodAssignment => ({
  pod_index: index,
  player_ids: ids,
  match_status: status,
  match_id: null,
  live_game_state: null,
  player_decks: {},
});

const standing = (id: string, total: number, roundPoints: number[], wins = 0): EventStandingsEntry => ({
  player_id: id,
  player_name: id.toUpperCase(),
  total_points: total,
  round_points: roundPoints,
  wins,
  kills: 0,
});

function event(overrides: Partial<EventResponse> = {}): EventResponse {
  return {
    id: 'e1',
    name: 'Friday Night',
    event_type: 'tournament',
    game_mode: null,
    status: 'active',
    current_round: 1,
    round_count: 3,
    player_count: 4,
    players: ['a', 'b', 'c', 'd'].map((id) => ({ player_id: id, player_name: id.toUpperCase(), avatar: null })),
    rounds: [
      { round_number: 1, status: 'in_progress', pods: [pod(0, ['a', 'b', 'c', 'd'])], results: [] },
      { round_number: 2, status: 'pending', pods: [], results: [] },
      { round_number: 3, status: 'pending', pods: [], results: [] },
    ],
    standings: [],
    draft_decks: [],
    sets: [],
    pod_id: 'pod',
    creator_id: 'a',
    custom_image: null,
    created_at: '2026-10-20T19:00:00Z',
    event_date: '2026-10-20',
    completed_at: null,
    ...overrides,
  };
}

describe('event list and labels', () => {
  it('groups live, upcoming and past events', () => {
    const groups = groupEvents([
      event({ id: '1', status: 'active' }),
      event({ id: '2', status: 'setup' }),
      event({ id: '3', status: 'completed' }),
      event({ id: '4', status: 'cancelled' }),
    ]);
    expect(groups.active.map((e) => e.id)).toEqual(['1']);
    expect(groups.upcoming.map((e) => e.id)).toEqual(['2']);
    expect(groups.past.map((e) => e.id)).toEqual(['3', '4']);
  });

  it('labels kinds and rounds', () => {
    expect(eventKindLabel({ event_type: 'tournament', game_mode: null })).toBe('Tournament');
    expect(eventKindLabel({ event_type: 'draft', game_mode: 'limited' })).toBe('Limited Draft');
    expect(roundsLabel({ status: 'active', current_round: 2, round_count: 4 })).toBe('Round 2/4');
    expect(roundsLabel({ status: 'setup', current_round: 0, round_count: 1 })).toBe('1 round');
    expect(startingLifeFor({ game_mode: 'limited' })).toBe(20);
    expect(startingLifeFor({ game_mode: 'commander' })).toBe(40);
  });

  it('builds the live view URL on the API origin', () => {
    expect(liveViewUrl('https://podpal.app', 'abc')).toBe('https://podpal.app/event/abc/live');
    expect(liveViewUrl('https://mtg-staging.turner-labs.net/', 'abc')).toBe('https://mtg-staging.turner-labs.net/event/abc/live');
  });
});

describe('create rules', () => {
  it('takes 4, 8 or 12 for tournaments and even 4-12 for drafts', () => {
    expect([3, 4, 6, 8, 12].map((n) => isValidPlayerCount('tournament', n))).toEqual([false, true, false, true, true]);
    expect([3, 4, 6, 7, 12, 14].map((n) => isValidPlayerCount('draft', n))).toEqual([false, true, true, false, true, false]);
  });

  it('targets the next valid count', () => {
    expect(targetPlayerCount('tournament', 5)).toBe(8);
    expect(targetPlayerCount('tournament', 13)).toBe(12);
    expect(targetPlayerCount('draft', 5)).toBe(6);
    expect(targetPlayerCount('draft', 0)).toBe(4);
  });

  it('clamps rounds and validates the form', () => {
    expect(clampRounds(0)).toBe(1);
    expect(clampRounds(42)).toBe(10);
    expect(clampRounds(Number.NaN)).toBe(1);
    expect(canCreateEvent({ name: ' x ', type: 'tournament', playerCount: 4, rounds: 3 })).toBe(true);
    expect(canCreateEvent({ name: '  ', type: 'tournament', playerCount: 4, rounds: 3 })).toBe(false);
    expect(canCreateEvent({ name: 'x', type: 'draft', playerCount: 5, rounds: 3 })).toBe(false);
  });
});

describe('standings and rounds', () => {
  const round: EventRound = {
    round_number: 1,
    status: 'completed',
    pods: [pod(0, ['a', 'b', 'c', 'd'], 'completed')],
    results: [
      { player_id: 'a', total: 2, placement_points: 1, kill_points: 1, alt_win_points: 0, scoop_penalty: 0 },
      { player_id: 'b', total: 5, placement_points: 4, kill_points: 1, alt_win_points: 0, scoop_penalty: 0 },
    ],
  };

  it('finds the table winner by points', () => {
    expect(podWinner(round, round.pods[0])).toEqual({ playerId: 'b', points: 5 });
    expect(podWinner(round, pod(0, ['a'], 'in_progress'))).toBeNull();
  });

  it('reports round deltas and the organizer next step', () => {
    const e = event({ rounds: [round, { round_number: 2, status: 'pending', pods: [], results: [] }] });
    expect(roundDelta(e, 'b')).toBe(5);
    expect(roundDelta(e, 'c')).toBeNull();
    expect(organizerStep(e)).toBe('advance');
    expect(organizerStep({ ...e, round_count: 1 })).toBe('complete');
    expect(organizerStep(event())).toBe('waiting');
    expect(myPod(e, 'c')?.pod_index).toBe(0);
    expect(myPod(e, 'zz')).toBeUndefined();
  });

  it('sorts standings and shows draft records', () => {
    expect(sortStandings([standing('a', 1, [1]), standing('b', 3, [3])]).map((s) => s.player_id)).toEqual(['b', 'a']);
    expect(recordLabel(standing('a', 2, [1, 0, 1], 2))).toBe('2-1');
  });

  it('rewinds standings to before a round and measures rank moves', () => {
    const after = [standing('a', 3, [1, 2]), standing('b', 4, [4, 0]), standing('c', 6, [1, 5])];
    const before = standingsBeforeRound(after, 2);
    expect(before.map((s) => s.total_points)).toEqual([1, 4, 1]);
    expect(before[0].round_points).toEqual([1]);
    const deltas = rankDeltas(before, after);
    expect(deltas).toEqual({ c: 2, b: -1, a: -1 });
    expect(topMover(deltas)).toBe('c');
    expect(topMover({ a: 0 })).toBeNull();
  });
});

describe('pickCinematic', () => {
  it('plays nothing on first sight or without change', () => {
    expect(pickCinematic(null, event())).toBeNull();
    expect(pickCinematic({ status: 'active', round: 1 }, event())).toBeNull();
  });

  it('plays the opening, reseed and closing on transitions', () => {
    expect(pickCinematic({ status: 'setup', round: 0 }, event())).toBe('opening');
    expect(pickCinematic({ status: 'active', round: 1 }, event({ current_round: 2 }))).toBe('reseed');
    expect(pickCinematic({ status: 'active', round: 3 }, event({ status: 'completed' }))).toBe('closing');
    expect(pickCinematic({ status: 'setup', round: 0 }, event({ status: 'cancelled' }))).toBeNull();
  });
});

describe('two-player tables (1v1 drafts)', () => {
  it('puts one seat per row, the top one rotated', () => {
    expect(slotRows(2)).toEqual([[1], [2]]);
    expect([1, 2].map((p) => isTopRow(p, 2))).toEqual([true, false]);
  });
});

describe('live game state', () => {
  const players: PlayerSlot[] = [1, 2, 3].map((position) => ({
    position,
    playerId: `p${position}`,
    playerName: `P${position}`,
    deckId: `d${position}`,
    deckName: 'Deck',
    commanderName: '',
    commanderImageUrl: '',
    isGuest: false,
  }));
  const start = createInitialGameState([1, 2, 3], 40, new Date('2026-10-20T19:00:00Z'));

  it('re-keys seat state by player id', () => {
    const state = gameReducer(start, { type: 'lifeChange', position: 2, delta: -5, now: 1 });
    expect(buildLiveGameState(players, state)).toEqual({
      elapsed_seconds: 0,
      player_states: {
        p1: { life: 40, eliminated: false, eliminated_by_player_id: null, elimination_type: null },
        p2: { life: 35, eliminated: false, eliminated_by_player_id: null, elimination_type: null },
        p3: { life: 40, eliminated: false, eliminated_by_player_id: null, elimination_type: null },
      },
    });
  });

  it('pushes eliminations at once and debounces the rest', () => {
    const out = gameReducer(start, { type: 'forceEliminate', position: 3, now: 5 });
    expect(eliminationCount(out)).toBe(1);
    expect(pushDelay(0, out)).toBe(0);
    expect(pushDelay(1, out)).toBeGreaterThan(0);
    expect(pushDelay(0, start)).toBeGreaterThan(0);
  });
});

describe('saved event match', () => {
  const saved: SavedEventMatch = {
    eventId: 'e1',
    eventName: 'Friday Night',
    podIndex: 0,
    round: 1,
    isAltWin: true,
    savedAt: 1_000_000,
    matchState: {
      playerCount: 4,
      players: [],
      layout: 'table',
      startingLife: 40,
      currentStep: 'game',
      gameState: createInitialGameState([1, 2], 40, new Date('2026-10-20T19:00:00Z')),
    },
  };

  it('round-trips, reviving the start time', () => {
    const back = deserializeSavedEventMatch(serializeSavedEventMatch(saved));
    expect(back?.matchState.gameState?.startTime).toBeInstanceOf(Date);
    expect(back?.isAltWin).toBe(true);
    expect(deserializeSavedEventMatch('{"eventId":"e1"}')).toBeNull();
    expect(deserializeSavedEventMatch('nope')).toBeNull();
  });

  it('resumes only the same live table in the current round, within a day', () => {
    const now = saved.savedAt + 1000;
    expect(isResumable(saved, event(), 0, now)).toBe(true);
    expect(isResumable(saved, event(), 1, now)).toBe(false);
    expect(isResumable(saved, event({ current_round: 2 }), 0, now)).toBe(false);
    expect(isResumable(saved, event({ status: 'cancelled' }), 0, now)).toBe(false);
    expect(isResumable(saved, event(), 0, saved.savedAt + 25 * 60 * 60 * 1000)).toBe(false);
    const done = event();
    done.rounds[0].pods[0].match_status = 'completed';
    expect(isResumable(saved, done, 0, now)).toBe(false);
  });
});

describe('startConflictMessage', () => {
  it('names the players already in another live event', () => {
    const error = {
      detail: {
        message: 'Some players are already in an active event',
        conflicts: [{ player_id: 'a', player_name: 'Ann', event_name: 'Cube Night' }],
      },
    };
    expect(startConflictMessage(error)).toBe('Ann is in "Cube Night"');
    expect(startConflictMessage({ detail: { message: 'Busy' } })).toBe('Busy');
    expect(startConflictMessage({ detail: 'plain' })).toBeNull();
    expect(startConflictMessage(new TypeError('offline'))).toBeNull();
  });
});
