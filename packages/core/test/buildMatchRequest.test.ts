import { describe, expect, it } from 'vitest';
import {
  buildMatchRequest,
  createInitialGameState,
  gameReducer,
  isRegisteredWithDeck,
  type ActiveGameState,
  type GameAction,
  type PlayerSlot,
} from '../src';

const START = new Date(2026, 9, 20, 23, 45); // late evening local time

function slot(position: number, extra: Partial<PlayerSlot> = {}): PlayerSlot {
  return {
    position,
    playerId: `p${position}`,
    playerName: `Player ${position}`,
    deckId: `d${position}`,
    deckName: `Deck ${position}`,
    commanderName: '',
    commanderImageUrl: '',
    isGuest: false,
    ...extra,
  };
}

function play(players: PlayerSlot[], ...actions: GameAction[]): ActiveGameState {
  const initial = createInitialGameState(players.map(p => p.position), 40, START);
  return actions.reduce(gameReducer, initial);
}

function winnerAt(players: PlayerSlot[], position: number) {
  const winner = players.find(p => p.position === position);
  if (!isRegisteredWithDeck(winner)) throw new Error('bad winner');
  return winner;
}

describe('buildMatchRequest', () => {
  const players = [1, 2, 3, 4].map(p => slot(p));

  it('assigns placements from elimination timestamps, most recent = 2nd', () => {
    const state = play(
      players,
      { type: 'forceEliminate', position: 2, now: 300 },
      { type: 'forceEliminate', position: 4, now: 100 },
      { type: 'forceEliminate', position: 3, now: 200 },
      { type: 'selectKiller', position: 2, killerPlayerId: 'p1' },
      { type: 'selectKiller', position: 3, killerPlayerId: 'p2' },
      { type: 'selectKiller', position: 4, killerPlayerId: 'p1' },
      { type: 'setElapsedSeconds', seconds: 2400 },
    );
    const request = buildMatchRequest(players, state, winnerAt(players, 1));

    expect(request).toEqual({
      player_deck_pairs: [
        { player_id: 'p1', deck_id: 'd1' },
        { player_id: 'p2', deck_id: 'd2' },
        { player_id: 'p3', deck_id: 'd3' },
        { player_id: 'p4', deck_id: 'd4' },
      ],
      winner_player_id: 'p1',
      winner_deck_id: 'd1',
      match_date: '2026-10-20', // local date of startTime, not UTC
      duration_seconds: 2400,
      first_player_position: undefined,
      elimination_orders: { p1: 1, p2: 2, p3: 3, p4: 4 },
      elimination_details: {
        p2: { eliminated_by_player_id: 'p1', elimination_type: 'kill' },
        p3: { eliminated_by_player_id: 'p2', elimination_type: 'kill' },
        p4: { eliminated_by_player_id: 'p1', elimination_type: 'kill' },
      },
      started_at: START.toISOString(), // places the game in the pod's game night
    });
  });

  it('a scoop has no killer', () => {
    const state = play(
      players,
      { type: 'forceEliminate', position: 3, now: 100 },
      { type: 'selectScoop', position: 3 },
    );
    const request = buildMatchRequest(players, state, winnerAt(players, 1));
    expect(request.elimination_details).toEqual({
      p3: { eliminated_by_player_id: undefined, elimination_type: 'scoop' },
    });
    expect(request.elimination_orders).toEqual({ p1: 1, p3: 2 });
  });

  it('omits elimination_details when nothing was confirmed', () => {
    const state = play(players, { type: 'forceEliminate', position: 3, now: 100 });
    const request = buildMatchRequest(players, state, winnerAt(players, 2));
    expect(request.elimination_details).toBeUndefined();
    expect(request.elimination_orders).toEqual({ p2: 1, p3: 2 });
  });

  it('skips (does not renumber) the winner\'s own elimination slot', () => {
    // End Game picked an eliminated player as winner
    const state = play(
      players,
      { type: 'forceEliminate', position: 2, now: 300 },
      { type: 'forceEliminate', position: 3, now: 200 },
    );
    const request = buildMatchRequest(players, state, winnerAt(players, 2));
    expect(request.elimination_orders).toEqual({ p2: 1, p3: 3 });
  });

  it('revived players have no timestamp and get no placement', () => {
    const state = play(
      players,
      { type: 'forceEliminate', position: 3, now: 200 },
      { type: 'lifeChange', position: 4, delta: -40, now: 100 },
      { type: 'revive', position: 4 },
    );
    const request = buildMatchRequest(players, state, winnerAt(players, 1));
    expect(request.elimination_orders).toEqual({ p1: 1, p3: 2 });
  });

  it('maps the first player to their index among saved pairs', () => {
    const withGuest = [slot(1), slot(2, { playerId: null, deckId: null, isGuest: true }), slot(3), slot(4)];
    const state = play(withGuest, { type: 'setFirstPlayer', position: 3 });
    const request = buildMatchRequest(withGuest, state, winnerAt(withGuest, 1));
    expect(request.player_deck_pairs.map(p => p.player_id)).toEqual(['p1', 'p3', 'p4']);
    expect(request.first_player_position).toBe(1);
  });

  it('leaves first_player_position undefined for a guest first player', () => {
    const withGuest = [slot(1), slot(2, { playerId: null, deckId: null, isGuest: true }), slot(3)];
    const state = play(withGuest, { type: 'setFirstPlayer', position: 2 });
    expect(buildMatchRequest(withGuest, state, winnerAt(withGuest, 1)).first_player_position).toBeUndefined();
  });

  it('leaves first_player_position undefined if the first player has no deck', () => {
    const noDeck = [slot(1), slot(2, { deckId: null }), slot(3)];
    const state = play(noDeck, { type: 'setFirstPlayer', position: 2 });
    expect(buildMatchRequest(noDeck, state, winnerAt(noDeck, 1)).first_player_position).toBeUndefined();
  });

  describe('borrowed decks', () => {
    const borrowing = [slot(1), slot(2, { deckId: 'd3b', borrowedFromPlayerId: 'p3', borrowedFromPlayerName: 'Player 3' }), slot(3)];
    const state = play(borrowing);

    it('includes borrowed_from_player_id by default', () => {
      const request = buildMatchRequest(borrowing, state, winnerAt(borrowing, 1));
      expect(request.player_deck_pairs).toEqual([
        { player_id: 'p1', deck_id: 'd1' },
        { player_id: 'p2', deck_id: 'd3b', borrowed_from_player_id: 'p3' },
        { player_id: 'p3', deck_id: 'd3' },
      ]);
      expect('borrowed_from_player_id' in request.player_deck_pairs[0]).toBe(false);
    });

    it('drops it with includeBorrowedDecks: false (event matches)', () => {
      const request = buildMatchRequest(borrowing, state, winnerAt(borrowing, 1), { includeBorrowedDecks: false });
      expect(request.player_deck_pairs[1]).toEqual({ player_id: 'p2', deck_id: 'd3b' });
    });
  });
});

describe('isRegisteredWithDeck', () => {
  it('requires both a player id and a deck id', () => {
    expect(isRegisteredWithDeck(slot(1))).toBe(true);
    expect(isRegisteredWithDeck(slot(1, { playerId: null }))).toBe(false);
    expect(isRegisteredWithDeck(slot(1, { deckId: null }))).toBe(false);
    expect(isRegisteredWithDeck(undefined)).toBe(false);
  });
});

describe('buildMatchRequest after an alternative win', () => {
  const players = [1, 2, 3, 4].map(p => slot(p));

  it('marks the winner and has everyone still in share 2nd, with those out after them', () => {
    const state = play(
      players,
      { type: 'forceEliminate', position: 4, now: 100 },
      { type: 'selectKiller', position: 4, killerPlayerId: 'p2' },
      { type: 'altWin' },
    );
    const request = buildMatchRequest(players, state, winnerAt(players, 3));
    expect(request.player_deck_pairs.find(p => p.player_id === 'p3')?.is_alt_win).toBe(true);
    expect(request.player_deck_pairs.filter(p => p.is_alt_win)).toHaveLength(1);
    expect(request.elimination_orders).toEqual({ p3: 1, p1: 2, p2: 2, p4: 3 });
    // Nobody still in is given a knockout
    expect(Object.keys(request.elimination_details ?? {})).toEqual(['p4']);
  });

  it('leaves an ordinary win as it was', () => {
    const state = play(players, { type: 'forceEliminate', position: 4, now: 100 });
    const request = buildMatchRequest(players, state, winnerAt(players, 3));
    expect(request.player_deck_pairs.some(p => 'is_alt_win' in p)).toBe(false);
    expect(request.elimination_orders).toEqual({ p3: 1, p4: 2 });
  });
});
