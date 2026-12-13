import { describe, expect, it } from 'vitest';
import {
  FACING_GLYPH,
  FACINGS,
  LIFE_PRESETS,
  LOADING_AFTER_SPLASH_MS,
  LOADING_CYCLE_MS,
  LOADING_STILL_MS,
  PLAYER_COUNTS,
  PREVIEW_REDRAW_MS,
  buildMatchRequest,
  createInitialGameState,
  emptySeat,
  formatWinnerLength,
  isLifePreset,
  lastTableFromMatch,
  lastTableFromState,
  lastTableKey,
  lastTableSlots,
  loadingKnotAfterLaunch,
  loadingKnotAfterSplash,
  loadingKnotStill,
  loadingKnotTimeline,
  parseLastTable,
  parseStartingLife,
  seatDice,
  previewSeatFrame,
  previewTable,
  restoreLastTable,
  seatGeometry,
  serializeLastTable,
  tableFaces,
  tableSlots,
  winnerPlacings,
  type ActiveGameState,
  type Facing,
  type LastTable,
  type MatchState,
  type PlayerSlot,
  type TableDeck,
  type TablePlayer,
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

const POD_PLAYERS: TablePlayer[] = [
  { id: 'p1', name: 'Nathan', picture: 'https://photo.test/nathan.jpg', kill_messages: ['Tapped out'], dice: 'molten' },
  { id: 'p2', name: 'Jess', custom_avatar: 'data:image/png;base64,AAAA', picture: 'https://photo.test/jess.jpg' },
  { id: 'p3', name: 'Priya' },
  { id: 'p4', name: 'Theo' },
];

const POD_DECKS: TableDeck[] = [
  { id: 'd1', name: 'Ninja Tax', player_id: 'p1', commander: "Yuriko, the Tiger's Shadow", commander_image_url: 'https://art.test/yuriko.jpg' },
  { id: 'd2', name: 'Death Taxes Twice', player_id: 'p2', commander: 'Teysa Karlov', commander_image_url: 'https://art.test/teysa.jpg' },
  { id: 'd3', name: 'Zur Thing', player_id: 'p3', commander: 'Zur the Enchanter' },
  { id: 'd4', name: 'Hasty Fatties', player_id: 'p4', commander: 'Xenagos, God of Revels', commander_image_url: 'https://art.test/xenagos.jpg' },
];

function table(players: PlayerSlot[], extra: Partial<LastTable> = {}): LastTable {
  return { playerCount: players.length, startingLife: 40, facing: 'across', players, ...extra };
}

describe('new game choices', () => {
  it('offers two to six players and 20, 30 and 40 life', () => {
    expect(PLAYER_COUNTS).toEqual([2, 3, 4, 5, 6]);
    expect(LIFE_PRESETS).toEqual([20, 30, 40]);
    expect(isLifePreset(40)).toBe(true);
    expect(isLifePreset(25)).toBe(false);
  });

  it('reads a typed life total inside the range the tracker has always allowed', () => {
    expect(parseStartingLife('25')).toBe(25);
    expect(parseStartingLife(' 100 ')).toBe(100);
    expect(parseStartingLife('1')).toBe(1);
    expect(parseStartingLife('200')).toBe(200);
  });

  it('gives null for anything that is not a life total', () => {
    for (const text of ['', ' ', '0', '201', '-5', '2.5', 'forty', '4o', '1e2']) {
      expect(parseStartingLife(text), text).toBeNull();
    }
  });
});

describe('previewTable', () => {
  it('draws one seat per player, laid out by seatGeometry', () => {
    for (const facing of ['across', 'outward', 'oneway'] as Facing[]) {
      for (const count of PLAYER_COUNTS) {
        const geometry = seatGeometry(count, facing);
        const preview = previewTable(count, facing);
        expect(preview.seats).toHaveLength(count);
        expect(preview.columns).toEqual(geometry.columns);
        expect(preview.seats).toEqual(geometry.slots.slice(0, count));
      }
    }
  });

  it('leaves the spare corner of a three or five player table open', () => {
    expect(previewTable(3, 'across').seats.map((seat) => seat.position)).toEqual([1, 2, 3]);
    expect(previewTable(5, 'oneway').seats.map((seat) => seat.position)).toEqual([1, 2, 3, 4, 5]);
    // Facing outward has no spare slot
    expect(previewTable(5, 'outward').seats).toEqual(seatGeometry(5, 'outward').slots);
  });

  it('turns the far row for across, the ends for outward and nobody for one way', () => {
    expect(previewTable(4, 'across').seats.map((seat) => seat.rotation)).toEqual([180, 180, 0, 0]);
    expect(previewTable(4, 'outward').seats.map((seat) => seat.rotation)).toEqual([90, 180, 0, -90]);
    expect(previewTable(4, 'oneway').seats.map((seat) => seat.rotation)).toEqual([0, 0, 0, 0]);
  });
});

describe('previewSeatFrame', () => {
  // draw() in the design's screens/setup.html
  function design(elapsed: number, index: number) {
    const fade = elapsed / 320;
    const e = 1 - Math.pow(1 - Math.min(1, Math.max(0, fade)), 3);
    const k = Math.min(1, Math.max(0, e * 1.4 - index * 0.08));
    return { opacity: k, scale: 0.9 + 0.1 * k };
  }

  it('matches the design frame for frame', () => {
    for (let elapsed = 0; elapsed <= 400; elapsed += 20) {
      for (let index = 0; index < 6; index++) {
        const frame = previewSeatFrame(elapsed, index);
        const want = design(elapsed, index);
        expect(frame.opacity).toBeCloseTo(want.opacity, 10);
        expect(frame.scale).toBeCloseTo(want.scale, 10);
      }
    }
  });

  it('starts every seat out and small, and ends every seat in at full size', () => {
    for (let index = 0; index < 6; index++) {
      expect(previewSeatFrame(0, index)).toEqual({ opacity: 0, scale: 0.9 });
      expect(previewSeatFrame(PREVIEW_REDRAW_MS, index)).toEqual({ opacity: 1, scale: 1 });
      expect(previewSeatFrame(5000, index)).toEqual({ opacity: 1, scale: 1 });
    }
  });

  it('brings each seat in a little after the one before', () => {
    const at = 80;
    const opacities = [0, 1, 2, 3, 4, 5].map((index) => previewSeatFrame(at, index).opacity);
    for (let i = 1; i < opacities.length; i++) expect(opacities[i]).toBeLessThan(opacities[i - 1]);
  });

  it('treats a time that is not a number as the start', () => {
    expect(previewSeatFrame(Number.NaN, 0)).toEqual({ opacity: 0, scale: 0.9 });
  });
});

describe('tableSlots', () => {
  it('opens every slot of an empty table', () => {
    expect(tableSlots(4, 'across')).toEqual([1, 2, 3, 4].map(emptySeat));
    // Three across carries a spare slot; three outward does not
    expect(tableSlots(3, 'across')).toHaveLength(4);
    expect(tableSlots(3, 'outward')).toHaveLength(3);
    expect(tableSlots(5, 'oneway')).toHaveLength(6);
  });

  it('keeps players in their own seats and opens the rest', () => {
    const seated = [slot(1), slot(4)];
    const slots = tableSlots(3, 'across', seated);
    expect(slots.map((s) => s.playerId)).toEqual(['p1', null, null, 'p4']);
    expect(slots.map((s) => s.position)).toEqual([1, 2, 3, 4]);
  });

  it('never drops a seat the table has no slot for', () => {
    const slots = tableSlots(3, 'outward', [slot(1), slot(2), slot(4)]);
    expect(slots).toHaveLength(4);
    expect(slots[3].playerId).toBe('p4');
  });
});

describe('lastTableKey', () => {
  it('keeps one table per pod', () => {
    expect(lastTableKey('pod1')).toBe('podpal.lastTable.pod1');
    expect(lastTableKey('pod2')).not.toBe(lastTableKey('pod1'));
    expect(lastTableKey(null)).toBe('podpal.lastTable');
    expect(lastTableKey()).toBe('podpal.lastTable');
  });
});

describe('restoreLastTable', () => {
  it('brings back players, decks, seats, life and facing', () => {
    const kept = table([slot(1), slot(2), slot(3), slot(4)], { startingLife: 30, facing: 'outward' });
    const restored = restoreLastTable(kept, { players: POD_PLAYERS, decks: POD_DECKS });
    expect(restored).not.toBeNull();
    expect(restored!.playerCount).toBe(4);
    expect(restored!.startingLife).toBe(30);
    expect(restored!.facing).toBe('outward');
    expect(restored!.players.map((seat) => [seat.position, seat.playerId, seat.deckId])).toEqual([
      [1, 'p1', 'd1'],
      [2, 'p2', 'd2'],
      [3, 'p3', 'd3'],
      [4, 'p4', 'd4'],
    ]);
  });

  it('uses the names, art, kill messages and dice the pod has today', () => {
    const restored = restoreLastTable(table([slot(1), slot(3)]), { players: POD_PLAYERS, decks: POD_DECKS })!;
    expect(restored.players[0]).toEqual({
      position: 1,
      playerId: 'p1',
      playerName: 'Nathan',
      deckId: 'd1',
      deckName: 'Ninja Tax',
      commanderName: "Yuriko, the Tiger's Shadow",
      commanderImageUrl: 'https://art.test/yuriko.jpg',
      isGuest: false,
      killMessages: ['Tapped out'],
      dice: 'molten',
    });
    // No art on the deck is an empty address, as the tracker stores it
    expect(restored.players[1].commanderImageUrl).toBe('');
    expect(restored.players[1].killMessages).toBeUndefined();
    expect(restored.players[1].dice).toBeUndefined();
  });

  it('fills a table rebuilt from a match, which has no commander names', () => {
    const fromMatch = lastTableFromMatch({
      players: [
        { player_id: 'p4', player_name: 'Theo (old name)', deck_id: 'd4', deck_name: 'Hasty' },
        { player_id: 'p1', player_name: 'Nathan', deck_id: 'd1', deck_name: 'Ninja Tax' },
      ],
    });
    const restored = restoreLastTable(fromMatch, { players: POD_PLAYERS, decks: POD_DECKS })!;
    expect(restored.players.map((seat) => [seat.position, seat.playerName, seat.deckName, seat.commanderName])).toEqual([
      [1, 'Theo', 'Hasty Fatties', 'Xenagos, God of Revels'],
      [2, 'Nathan', 'Ninja Tax', "Yuriko, the Tiger's Shadow"],
    ]);
    expect(restored.startingLife).toBe(40);
    expect(restored.facing).toBe('across');
  });

  it('opens the seat of a player who has left the pod', () => {
    const kept = table([slot(1), slot(2), slot(3, { playerId: 'gone', deckId: 'd3' }), slot(4)]);
    const restored = restoreLastTable(kept, { players: POD_PLAYERS, decks: POD_DECKS })!;
    expect(restored.playerCount).toBe(4);
    expect(restored.players.map((seat) => seat.position)).toEqual([1, 2, 4]);
  });

  it('opens the seat of a deck that was deleted or disabled', () => {
    const decks = POD_DECKS.filter((deck) => deck.id !== 'd2').map((deck) => (deck.id === 'd3' ? { ...deck, disabled: true } : deck));
    const restored = restoreLastTable(table([slot(1), slot(2), slot(3), slot(4)]), { players: POD_PLAYERS, decks })!;
    expect(restored.playerCount).toBe(4);
    expect(restored.players.map((seat) => seat.playerId)).toEqual(['p1', 'p4']);
  });

  it('keeps a borrowed deck borrowed, from its owner as named today', () => {
    const kept = table([
      slot(1, { deckId: 'd2', borrowedFromPlayerId: 'p2', borrowedFromPlayerName: 'Jessica' }),
      slot(2, { deckId: 'd1' }),
    ]);
    const restored = restoreLastTable(kept, { players: POD_PLAYERS, decks: POD_DECKS })!;
    expect(restored.players[0].borrowedFromPlayerId).toBe('p2');
    expect(restored.players[0].borrowedFromPlayerName).toBe('Jess');
    // The match the fallback is built from may not say a deck was borrowed: its owner does
    expect(restored.players[1].borrowedFromPlayerId).toBe('p1');
    expect(restored.players[1].borrowedFromPlayerName).toBe('Nathan');
  });

  it('keeps a guest as they were kept', () => {
    const guest = slot(3, { playerId: 'g1', playerName: 'Sam', deckId: null, deckName: 'Guest Deck', isGuest: true });
    const restored = restoreLastTable(table([slot(1), slot(2), guest]), { players: POD_PLAYERS, decks: POD_DECKS })!;
    expect(restored.players[2]).toEqual(guest);
    expect(restored.playerCount).toBe(3);
  });

  it('seats nobody twice', () => {
    const restored = restoreLastTable(table([slot(1), slot(2, { playerId: 'p1', deckId: 'd1' })]), { players: POD_PLAYERS, decks: POD_DECKS })!;
    expect(restored.players).toHaveLength(1);
  });

  it('deals seats in order when the table has no slot for one of them', () => {
    // Positions 1, 2 and 4 belong to a three-player table facing across; facing outward it has three slots
    const kept = table([slot(1), slot(2), slot(4)], { facing: 'outward' });
    const restored = restoreLastTable(kept, { players: POD_PLAYERS, decks: POD_DECKS })!;
    expect(restored.players.map((seat) => [seat.position, seat.playerId])).toEqual([
      [1, 'p1'],
      [2, 'p2'],
      [3, 'p4'],
    ]);
  });

  it('is null when there is no table or nobody from it is left', () => {
    expect(restoreLastTable(null, { players: POD_PLAYERS, decks: POD_DECKS })).toBeNull();
    expect(restoreLastTable(undefined, { players: POD_PLAYERS, decks: POD_DECKS })).toBeNull();
    expect(restoreLastTable(table([slot(1), slot(2)]), { players: [], decks: [] })).toBeNull();
  });

  it('survives the trip through the device and into seat assignment', () => {
    const players = [slot(1), slot(2), slot(4)];
    const state: MatchState = {
      playerCount: 3,
      players,
      layout: 'table',
      facing: 'oneway',
      startingLife: 25,
      currentStep: 'winner',
      gameState: createInitialGameState([1, 2, 4], 25, new Date(2026, 11, 6, 20, 0)),
    };
    const stored = serializeLastTable(lastTableFromState(state));
    const restored = restoreLastTable(parseLastTable(stored), { players: POD_PLAYERS, decks: POD_DECKS })!;
    const slots = tableSlots(restored.playerCount, restored.facing, lastTableSlots(restored));
    expect(restored.startingLife).toBe(25);
    expect(restored.facing).toBe('oneway');
    expect(slots.map((s) => s.playerId)).toEqual(['p1', 'p2', null, 'p4']);
    expect(slots[0].deckName).toBe('Ninja Tax');
  });
});

describe('tableFaces', () => {
  it('lists the table in seat order with each face the pod has', () => {
    const kept = table([slot(1), slot(2), slot(3)]);
    expect(tableFaces(kept, POD_PLAYERS)).toEqual([
      { key: 'p1', playerId: 'p1', name: 'Nathan', photo: 'https://photo.test/nathan.jpg' },
      { key: 'p2', playerId: 'p2', name: 'Jess', photo: 'data:image/png;base64,AAAA' },
      { key: 'p3', playerId: 'p3', name: 'Priya', photo: null },
    ]);
  });

  it('gives a guest their name and no photo', () => {
    const guest = slot(2, { playerId: 'g1', playerName: 'Sam', isGuest: true });
    expect(tableFaces(table([slot(1), guest]), POD_PLAYERS)[1]).toEqual({ key: 'g1', playerId: null, name: 'Sam', photo: null });
  });
});

describe('formatWinnerLength', () => {
  it('writes hours and minutes', () => {
    expect(formatWinnerLength(4320)).toBe('1h 12m');
    expect(formatWinnerLength(3600)).toBe('1h 0m');
    expect(formatWinnerLength(2 * 3600 + 59 * 60 + 59)).toBe('2h 59m');
  });

  it('writes minutes alone under an hour and seconds under a minute', () => {
    expect(formatWinnerLength(48 * 60 + 30)).toBe('48m');
    expect(formatWinnerLength(60)).toBe('1m');
    expect(formatWinnerLength(35)).toBe('35s');
    expect(formatWinnerLength(0)).toBe('0s');
  });

  it('treats a length that is not a number as nothing', () => {
    expect(formatWinnerLength(Number.NaN)).toBe('0s');
    expect(formatWinnerLength(-5)).toBe('0s');
  });
});

describe('winnerPlacings', () => {
  function game(positions: number[], out: Record<number, number>): ActiveGameState {
    const state = createInitialGameState(positions, 40, new Date(2026, 11, 6, 19, 0));
    for (const [position, eliminatedAt] of Object.entries(out)) {
      state.playerStates[Number(position)] = {
        ...state.playerStates[Number(position)],
        life: 0,
        eliminated: true,
        eliminatedAt,
        eliminationConfirmed: true,
        eliminationType: 'kill',
      };
    }
    return state;
  }

  it('puts the last player out second', () => {
    const players = [slot(1), slot(2), slot(3), slot(4)];
    const { winner, others } = winnerPlacings(players, game([1, 2, 3, 4], { 2: 3000, 3: 2000, 4: 1000 }), 1);
    expect(winner?.position).toBe(1);
    expect(others.map((placing) => [placing.place, placing.player.position])).toEqual([
      [2, 2],
      [3, 3],
      [4, 4],
    ]);
  });

  it('numbers places the way the saved match does', () => {
    const players = [slot(1), slot(2), slot(3), slot(4), slot(5)];
    const state = game([1, 2, 3, 4, 5], { 1: 500, 2: 4000, 4: 2500, 5: 100 });
    const request = buildMatchRequest(players, state, players[2] as PlayerSlot & { playerId: string; deckId: string });
    const { others } = winnerPlacings(players, state, 3);
    for (const { place, player } of others) {
      expect(place).toBe(request.elimination_orders![player.playerId!]);
    }
  });

  it('after an alternative win, has everyone still in share 2nd and those out follow, as the saved match does', () => {
    const players = [slot(1), slot(2), slot(3), slot(4)];
    const state = { ...game([1, 2, 3, 4], { 4: 1000 }), altWin: true };
    const { others } = winnerPlacings(players, state, 3);
    expect(others.map((placing) => [placing.place, placing.player.position])).toEqual([
      [2, 1],
      [2, 2],
      [3, 4],
    ]);
    const request = buildMatchRequest(players, state, players[2] as PlayerSlot & { playerId: string; deckId: string });
    for (const { place, player } of others) {
      expect(place).toBe(request.elimination_orders![player.playerId!]);
    }
  });

  it('skips the number the winner would have had when a put-out player is named the winner', () => {
    const players = [slot(1), slot(2), slot(3)];
    // Seat 2 went out last and was then picked as the winner through End game
    const state = game([1, 2, 3], { 2: 3000, 3: 2000 });
    const { winner, others } = winnerPlacings(players, state, 2);
    const request = buildMatchRequest(players, state, players[1] as PlayerSlot & { playerId: string; deckId: string });
    expect(winner?.position).toBe(2);
    expect(others).toEqual([
      { place: 3, player: players[2] },
      { place: null, player: players[0] },
    ]);
    expect(request.elimination_orders).toEqual({ p2: 1, p3: 3 });
  });

  it('lists players who were never put out last, in seat order, without a place', () => {
    const players = [slot(1), slot(2), slot(3), slot(4)];
    const { others } = winnerPlacings(players, game([1, 2, 3, 4], { 3: 1000 }), 2);
    expect(others.map((placing) => [placing.place, placing.player.position])).toEqual([
      [2, 3],
      [null, 1],
      [null, 4],
    ]);
  });

  it('finds the winner as the one player left when no seat is named', () => {
    const players = [slot(1), slot(2), slot(3)];
    const { winner } = winnerPlacings(players, game([1, 2, 3], { 1: 1000, 3: 2000 }), undefined);
    expect(winner?.position).toBe(2);
  });

  it('has no winner without a game', () => {
    expect(winnerPlacings([slot(1), slot(2)], undefined, undefined)).toEqual({
      winner: null,
      others: [
        { place: null, player: slot(1) },
        { place: null, player: slot(2) },
      ],
    });
  });
});

describe('loadingKnotAfterLaunch', () => {
  it('starts on the still frame the launch screen shows', () => {
    expect(loadingKnotAfterLaunch(0)).toEqual(loadingKnotStill());
    expect(loadingKnotAfterLaunch(0)).toEqual(loadingKnotTimeline(LOADING_STILL_MS));
  });

  it('is the frame the launch screen is drawn as: every drop in, the glow at 0.4 and 1.1, the wordmark in, the bar full', () => {
    // apps/web/src/styles/play.css (.play-loading) holds these numbers; they change together
    const still = loadingKnotAfterLaunch(0);
    expect(still.petals).toEqual([0, 1, 2, 3].map(() => ({ opacity: 1, scale: 1 })));
    expect(still.glow.opacity).toBeCloseTo(0.4, 10);
    expect(still.glow.scale).toBeCloseTo(1.1, 10);
    expect(still.wordmark).toEqual({ opacity: 1, translateY: 0 });
    expect(still.bar).toEqual({ opacity: 1, fill: 1 });
    expect(still.opacity).toBe(1);
  });

  it('carries on round the loop from there', () => {
    expect(loadingKnotAfterLaunch(300)).toEqual(loadingKnotTimeline(LOADING_STILL_MS + 300));
    // One loop on, the still frame again
    expect(loadingKnotAfterLaunch(LOADING_CYCLE_MS)).toEqual(loadingKnotStill());
    // Past the fade the knot blooms from nothing
    const bloom = loadingKnotAfterLaunch(LOADING_CYCLE_MS - LOADING_STILL_MS);
    expect(bloom.opacity).toBe(1);
    expect(bloom.petals.every((petal) => petal.opacity === 0)).toBe(true);
  });

  it('treats a time that is not a number as the start', () => {
    expect(loadingKnotAfterLaunch(Number.NaN)).toEqual(loadingKnotStill());
    expect(loadingKnotAfterLaunch(-50)).toEqual(loadingKnotStill());
  });
});

describe('loadingKnotAfterSplash', () => {
  it('starts as the splash leaves it: the knot whole and nothing else', () => {
    const first = loadingKnotAfterSplash(0);
    expect(first.petals).toEqual([0, 1, 2, 3].map(() => ({ opacity: 1, scale: 1 })));
    expect(first.glow.opacity).toBe(0);
    expect(first.wordmark.opacity).toBe(0);
    expect(first.bar).toEqual({ opacity: 0, fill: 0 });
    expect(first.opacity).toBe(1);
  });

  it('holds the drops whole while the wordmark and the bar come in', () => {
    for (const elapsed of [1, 100, 200, 289]) {
      const frame = loadingKnotAfterSplash(elapsed);
      expect(frame.petals.every((petal) => petal.opacity === 1 && petal.scale === 1)).toBe(true);
      const timeline = loadingKnotTimeline(LOADING_AFTER_SPLASH_MS + elapsed);
      expect(frame.wordmark).toEqual(timeline.wordmark);
      expect(frame.bar).toEqual(timeline.bar);
      expect(frame.glow).toEqual(timeline.glow);
    }
    expect(loadingKnotAfterSplash(200).wordmark.opacity).toBeGreaterThan(0);
  });

  it('is the timeline itself once its own drops have landed, with no step between', () => {
    const before = loadingKnotAfterSplash(289);
    const after = loadingKnotAfterSplash(290);
    expect(after).toEqual(loadingKnotTimeline(LOADING_AFTER_SPLASH_MS + 290));
    expect(after.petals).toEqual(before.petals);
    expect(loadingKnotAfterSplash(LOADING_STILL_MS - LOADING_AFTER_SPLASH_MS)).toEqual(loadingKnotStill());
    // Round the loop the knot blooms from nothing, as designed
    const bloom = loadingKnotAfterSplash(LOADING_CYCLE_MS - LOADING_AFTER_SPLASH_MS);
    expect(bloom.petals.every((petal) => petal.opacity === 0)).toBe(true);
  });

  it('treats a time that is not a number as the start', () => {
    expect(loadingKnotAfterSplash(Number.NaN)).toEqual(loadingKnotAfterSplash(0));
    expect(loadingKnotAfterSplash(-20)).toEqual(loadingKnotAfterSplash(0));
  });
});

describe('FACING_GLYPH', () => {
  it('has an arrow drawing for every facing, inside the glyph', () => {
    for (const facing of FACINGS) {
      const numbers = FACING_GLYPH.arrows[facing].match(/-?\d+(\.\d+)?/g) ?? [];
      expect(numbers.length).toBeGreaterThan(0);
    }
    expect(FACING_GLYPH.phone.x + FACING_GLYPH.phone.width).toBeLessThan(FACING_GLYPH.width);
    expect(FACING_GLYPH.phone.y + FACING_GLYPH.phone.height).toBeLessThan(FACING_GLYPH.height);
  });
});

describe("a deck's own die", () => {
  it('rolls the deck’s die when it has one, whoever plays it, and the player’s otherwise', () => {
    expect(seatDice({ dice: 'molten' }, { dice: 'bone' })).toBe('bone');
    expect(seatDice({ dice: 'molten' }, { dice: null })).toBe('molten');
    expect(seatDice({ dice: 'molten' })).toBe('molten');
    expect(seatDice({}, {})).toBeNull();
  });

  it('comes back with a kept table', () => {
    const table = {
      playerCount: 3,
      startingLife: 40,
      players: [
        { position: 1, playerId: 'a', playerName: 'Alice', deckId: 'd1', deckName: 'Yuriko', commanderName: 'Yuriko', commanderImageUrl: '', isGuest: false },
        { position: 2, playerId: 'b', playerName: 'Bob', deckId: 'd2', deckName: 'Atraxa', commanderName: 'Atraxa', commanderImageUrl: '', isGuest: false },
      ],
    };
    const pod = {
      players: [{ id: 'a', name: 'Alice', dice: 'molten' }, { id: 'b', name: 'Bob', dice: 'neon' }],
      decks: [
        { id: 'd1', name: 'Yuriko', player_id: 'a', commander: 'Yuriko', dice: 'bone' },
        { id: 'd2', name: 'Atraxa', player_id: 'b', commander: 'Atraxa' },
      ],
    };
    const restored = restoreLastTable(table as never, pod);
    expect(restored?.players.map((seat) => seat.dice)).toEqual(['bone', 'neon']);
  });
});
