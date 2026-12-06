import { describe, expect, it } from 'vitest';
import {
  LAST_TABLE_LIFE,
  createInitialGameState,
  lastTableFromMatch,
  lastTableFromState,
  lastTableSlots,
  parseLastTable,
  placeSeats,
  seatGeometry,
  serializeLastTable,
  setFacing,
  type LastTable,
  type LastTableMatch,
  type MatchState,
  type PlayerSlot,
} from '../src';

function slot(position: number, extra: Partial<PlayerSlot> = {}): PlayerSlot {
  return {
    position,
    playerId: `p${position}`,
    playerName: `Player ${position}`,
    deckId: `d${position}`,
    deckName: `Deck ${position}`,
    commanderName: `Commander ${position}`,
    commanderImageUrl: `https://art.test/${position}.jpg`,
    isGuest: false,
    ...extra,
  };
}

function state(players: PlayerSlot[], extra: Partial<MatchState> = {}): MatchState {
  return {
    playerCount: players.length,
    players,
    layout: 'table',
    startingLife: 40,
    currentStep: 'winner',
    gameState: createInitialGameState(players.map((p) => p.position), 40, new Date(2026, 11, 4, 20, 0)),
    ...extra,
  };
}

/** `GET /matches/recent?limit=1`, the parts a table is rebuilt from (and a few it ignores) */
const RECENT_MATCH = {
  id: 'm1',
  winner_player_id: 'jess',
  match_date: '2026-12-04',
  duration_seconds: 5160,
  first_player_position: 2,
  players: [
    { player_id: 'jess', player_name: 'Jess', deck_id: 'd-teysa', deck_name: 'Death Taxes Twice', commander_image_url: 'https://art.test/teysa.jpg', is_winner: true, elimination_order: 1 },
    { player_id: 'nathan', player_name: 'Nathan', deck_id: 'd-yuriko', deck_name: 'Ninja Tax', commander_image_url: 'https://art.test/yuriko.jpg', is_winner: false, elimination_order: 2 },
    { player_id: 'owen', player_name: 'Owen', deck_id: 'd-breya', deck_name: 'Artifact Storm', commander_image_url: null, is_winner: false, elimination_order: 3, borrowed_from_player_id: 'theo', borrowed_from_player_name: 'Theo' },
  ],
};

describe('lastTableFromMatch', () => {
  it('seats the last match\'s players, with their decks, in the order the match lists them', () => {
    expect(lastTableFromMatch(RECENT_MATCH)).toEqual({
      playerCount: 3,
      startingLife: 40,
      facing: 'across',
      players: [
        { position: 1, playerId: 'jess', playerName: 'Jess', deckId: 'd-teysa', deckName: 'Death Taxes Twice', commanderName: '', commanderImageUrl: 'https://art.test/teysa.jpg', isGuest: false },
        { position: 2, playerId: 'nathan', playerName: 'Nathan', deckId: 'd-yuriko', deckName: 'Ninja Tax', commanderName: '', commanderImageUrl: 'https://art.test/yuriko.jpg', isGuest: false },
        {
          position: 3, playerId: 'owen', playerName: 'Owen', deckId: 'd-breya', deckName: 'Artifact Storm', commanderName: '', commanderImageUrl: '', isGuest: false,
          borrowedFromPlayerId: 'theo', borrowedFromPlayerName: 'Theo',
        },
      ],
    } satisfies LastTable);
  });

  it('uses 40 life and facing across, which a match does not record, unless told otherwise', () => {
    expect(LAST_TABLE_LIFE).toBe(40);
    const table = lastTableFromMatch(RECENT_MATCH, { startingLife: 30, facing: 'outward' });
    expect(table).toMatchObject({ startingLife: 30, facing: 'outward', playerCount: 3 });
    expect(lastTableFromMatch(RECENT_MATCH, { facing: 'oneway' })).toMatchObject({ startingLife: 40, facing: 'oneway' });
  });

  it('is null when there is no match or nobody in it', () => {
    expect(lastTableFromMatch(null)).toBeNull();
    expect(lastTableFromMatch(undefined)).toBeNull();
    expect(lastTableFromMatch({ players: [] })).toBeNull();
  });

  it('handles every table size and missing deck fields', () => {
    for (const n of [2, 3, 4, 5, 6]) {
      const match: LastTableMatch = {
        players: Array.from({ length: n }, (_, i) => ({ player_id: `p${i}`, player_name: `P${i}` })),
      };
      const table = lastTableFromMatch(match)!;
      expect(table.playerCount).toBe(n);
      expect(table.players.map((p) => p.position)).toEqual(Array.from({ length: n }, (_, i) => i + 1));
      expect(table.players[0]).toEqual({
        position: 1, playerId: 'p0', playerName: 'P0', deckId: null, deckName: '', commanderName: '', commanderImageUrl: '', isGuest: false,
      });
      // Every player has a slot at every facing
      for (const facing of ['across', 'outward', 'oneway'] as const) {
        const seated = placeSeats(seatGeometry(n, facing), table.players.map((p) => p.position));
        expect(seated.filter((s) => s.occupant !== null)).toHaveLength(n);
      }
    }
  });

  it('does not change the match', () => {
    const before = JSON.stringify(RECENT_MATCH);
    lastTableFromMatch(RECENT_MATCH);
    expect(JSON.stringify(RECENT_MATCH)).toBe(before);
  });
});

describe('lastTableFromState', () => {
  it('keeps players, decks, seats, life and facing', () => {
    const played = setFacing(state([slot(1), slot(2), slot(4)], { playerCount: 3, startingLife: 30 }), 'oneway');
    expect(lastTableFromState(played)).toEqual({
      playerCount: 3,
      startingLife: 30,
      facing: 'oneway',
      players: [
        { position: 1, playerId: 'p1', playerName: 'Player 1', deckId: 'd1', deckName: 'Deck 1', commanderName: 'Commander 1', commanderImageUrl: 'https://art.test/1.jpg', isGuest: false },
        { position: 2, playerId: 'p2', playerName: 'Player 2', deckId: 'd2', deckName: 'Deck 2', commanderName: 'Commander 2', commanderImageUrl: 'https://art.test/2.jpg', isGuest: false },
        // The seat they chose, not the next number
        { position: 4, playerId: 'p4', playerName: 'Player 4', deckId: 'd4', deckName: 'Deck 4', commanderName: 'Commander 4', commanderImageUrl: 'https://art.test/4.jpg', isGuest: false },
      ],
    });
  });

  it('a game from before Facing faces across', () => {
    expect(lastTableFromState(state([slot(1), slot(2)])).facing).toBe('across');
  });

  it('keeps guests, borrowed decks and kill messages, and drops empty slots', () => {
    const table = lastTableFromState(
      state([
        slot(3, { borrowedFromPlayerId: 'p9', borrowedFromPlayerName: 'Theo' }),
        slot(1, { killMessages: ['Tax collected'] }),
        slot(2, { playerId: null, deckId: null, playerName: 'Player 2', isGuest: true }),
        // An unfilled assignment slot
        slot(4, { playerId: null, deckId: null, playerName: '', deckName: '', isGuest: false }),
      ]),
    );
    expect(table.playerCount).toBe(3);
    expect(table.players.map((p) => p.position)).toEqual([1, 2, 3]);
    expect(table.players[0].killMessages).toEqual(['Tax collected']);
    expect(table.players[1]).toMatchObject({ playerId: null, isGuest: true, playerName: 'Player 2' });
    expect(table.players[2]).toMatchObject({ borrowedFromPlayerId: 'p9', borrowedFromPlayerName: 'Theo' });
    expect('borrowedFromPlayerId' in table.players[0]).toBe(false);
    expect('killMessages' in table.players[2]).toBe(false);
  });

  it('copies: later changes to the game do not reach the table', () => {
    const messages = ['gg'];
    const played = state([slot(1, { killMessages: messages }), slot(2)]);
    const table = lastTableFromState(played);
    played.players[0].playerName = 'Renamed';
    messages.push('again');
    expect(table.players[0].playerName).toBe('Player 1');
    expect(table.players[0].killMessages).toEqual(['gg']);
  });
});

describe('lastTableSlots', () => {
  it('gives the tracker its slots back, in position order', () => {
    const slots = [slot(1, { killMessages: ['Tax collected'] }), slot(2), slot(4, { borrowedFromPlayerId: 'p9', borrowedFromPlayerName: 'Theo' })];
    const table = lastTableFromState(state([slots[2], slots[0], slots[1]]));
    expect(lastTableSlots(table)).toEqual(slots);
    // New objects each time
    expect(lastTableSlots(table)[0]).not.toBe(table.players[0]);
  });

  it('a table from a match gives slots ready for the game', () => {
    const slots = lastTableSlots(lastTableFromMatch(RECENT_MATCH)!);
    expect(slots.map((s) => [s.position, s.playerId, s.deckId, s.isGuest])).toEqual([
      [1, 'jess', 'd-teysa', false],
      [2, 'nathan', 'd-yuriko', false],
      [3, 'owen', 'd-breya', false],
    ]);
  });
});

describe('keeping a table on the device', () => {
  const table = lastTableFromState(
    setFacing(state([slot(1, { killMessages: ['Tax collected'] }), slot(2, { playerId: null, deckId: null, isGuest: true }), slot(4)], { startingLife: 30 }), 'outward'),
  );

  it('survives a save and load unchanged', () => {
    const stored = serializeLastTable(table);
    expect(typeof stored).toBe('string');
    expect(parseLastTable(stored)).toEqual(table);
    // Already parsed is fine too
    expect(parseLastTable(JSON.parse(stored))).toEqual(table);
  });

  it('is null when nothing usable is stored', () => {
    for (const nothing of [null, undefined, '', 'not json', '{', 'null', '[]', '{}', 42, '{"players":[]}', '{"players":"x"}', '{"players":[{"position":0}]}']) {
      expect(parseLastTable(nothing)).toBeNull();
    }
  });

  it('a table kept before Facing existed faces across', () => {
    const { facing, ...old } = table;
    expect(facing).toBe('outward');
    expect(parseLastTable(JSON.stringify(old))?.facing).toBe('across');
    expect(parseLastTable(JSON.stringify({ ...old, facing: 'sideways' }))?.facing).toBe('across');
  });

  it('falls back to 40 life when the life is not usable', () => {
    for (const startingLife of [undefined, null, 0, -5, '40', NaN]) {
      expect(parseLastTable({ ...table, startingLife })?.startingLife).toBe(40);
    }
    expect(parseLastTable({ ...table, startingLife: 25 })?.startingLife).toBe(25);
  });

  it('drops seats it cannot read, sorts the rest and recounts', () => {
    const parsed = parseLastTable({
      playerCount: 9,
      startingLife: 40,
      facing: 'across',
      players: [
        { position: 3, playerId: 'c', playerName: 'Cal', deckId: 'dc', deckName: 'C deck', commanderName: '', commanderImageUrl: '', isGuest: false },
        'junk',
        null,
        { position: 1.5, playerId: 'x', playerName: 'Half seat' },
        { playerId: 'y', playerName: 'No seat' },
        // An empty slot
        { position: 2, playerId: null, playerName: '', isGuest: false },
        { position: 1, playerId: 'a', playerName: 'Ana' },
        // A second player in the same seat
        { position: 1, playerId: 'b', playerName: 'Ben' },
        { position: 4, playerId: null, playerName: 'Player 4', isGuest: true, killMessages: ['ok', 7] },
      ],
    });
    expect(parsed).toEqual({
      playerCount: 3,
      startingLife: 40,
      facing: 'across',
      players: [
        { position: 1, playerId: 'a', playerName: 'Ana', deckId: null, deckName: '', commanderName: '', commanderImageUrl: '', isGuest: false },
        { position: 3, playerId: 'c', playerName: 'Cal', deckId: 'dc', deckName: 'C deck', commanderName: '', commanderImageUrl: '', isGuest: false },
        { position: 4, playerId: null, playerName: 'Player 4', deckId: null, deckName: '', commanderName: '', commanderImageUrl: '', isGuest: true, killMessages: ['ok'] },
      ],
    });
  });
});
