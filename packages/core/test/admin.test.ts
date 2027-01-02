import { describe, expect, it } from 'vitest';
import {
  addDraftSeat,
  adminDateLabel,
  adminDeckChips,
  adminDeckFigures,
  adminGamesIn,
  adminDeckGroups,
  adminGameChips,
  adminGameDay,
  adminPlayerRows,
  reachesBefore,
  buildGameSave,
  draftReady,
  draftStory,
  draftWinnerId,
  filterAdminGames,
  gameDraftFrom,
  lengthParts,
  lengthSeconds,
  mergeGames,
  moveDraftFinish,
  newGameDraft,
  ordinal,
  removeDraftSeat,
  setDraftFirst,
  setDraftOut,
  setDraftSeat,
  type AdminGame,
  type AdminSeat,
} from '../src';

const seat = (id: string, deck = `${id}-deck`, extra: Partial<AdminGame['players'][number]> = {}) => ({
  player_id: id,
  player_name: id[0].toUpperCase() + id.slice(1),
  deck_id: deck,
  deck_name: `${id} deck`,
  ...extra,
});

/** Jess wins by an alt win; Owen out first (Jess), Nathan scooped. Owen borrows Theo's deck. Nathan went first. */
const game: AdminGame = {
  id: 'g1',
  pod_id: 'tnm',
  match_date: '2026-12-04',
  duration_seconds: 5160,
  first_player_position: 1,
  winner_player_id: 'jess',
  winner_deck_id: 'jess-deck',
  players: [
    seat('jess', 'jess-deck', { is_winner: true, elimination_order: 1, is_alt_win: true }),
    seat('nathan', 'nathan-deck', { elimination_order: 2, elimination_type: 'scoop' }),
    seat('owen', 'theo-deck', {
      elimination_order: 3,
      elimination_type: 'kill',
      eliminated_by_player_id: 'jess',
      borrowed_from_player_id: 'theo',
      borrowed_from_player_name: 'Theo',
    }),
  ],
};

const newSeat = (id: string, deck = `${id}-deck`): AdminSeat => ({
  player_id: id,
  player_name: id,
  deck_id: deck,
  deck_name: `${id} deck`,
  borrowed_from_player_id: null,
  borrowed_from_player_name: null,
});

describe('the game draft', () => {
  it('reads a recorded game as its story', () => {
    const draft = gameDraftFrom(game);
    expect(draft.finish).toEqual(['owen', 'nathan', 'jess']);
    expect(draft.order_known).toBe(true);
    expect(draft.first_player_id).toBe('nathan');
    expect(draft.alt_win).toBe(true);
    expect(draft.out).toEqual({ owen: { type: 'kill', by: 'jess' }, nathan: { type: 'scoop' } });
    expect(draftStory(draft).map((row) => [row.seat.player_id, row.place, row.isWinner])).toEqual([
      ['owen', 3, false],
      ['nathan', 2, false],
      ['jess', 1, true],
    ]);
  });

  it('saves the whole story back, so an edit loses nothing', () => {
    const save = buildGameSave({ ...gameDraftFrom(game), match_date: '2026-12-05' });
    expect(save).toEqual({
      player_deck_pairs: [
        { player_id: 'jess', deck_id: 'jess-deck', borrowed_from_player_id: null, is_alt_win: true },
        { player_id: 'nathan', deck_id: 'nathan-deck', borrowed_from_player_id: null, is_alt_win: false },
        { player_id: 'owen', deck_id: 'theo-deck', borrowed_from_player_id: 'theo', is_alt_win: false },
      ],
      winner_player_id: 'jess',
      winner_deck_id: 'jess-deck',
      match_date: '2026-12-05',
      duration_seconds: 5160,
      first_player_position: 1,
      elimination_orders: { owen: 3, nathan: 2, jess: 1 },
      elimination_details: {
        owen: { elimination_type: 'kill', eliminated_by_player_id: 'jess' },
        nathan: { elimination_type: 'scoop' },
      },
      pod_id: 'tnm',
    });
  });

  it('keeps a game that only recorded its winner as it was, until someone drags the order', () => {
    const bare: AdminGame = {
      ...game,
      first_player_position: null,
      players: [seat('jess', 'jess-deck', { is_winner: true }), seat('nathan'), seat('owen')],
    };
    const draft = gameDraftFrom(bare);
    expect(draft.order_known).toBe(false);
    expect(draftStory(draft).map((row) => row.place)).toEqual([null, null, 1]);
    const save = buildGameSave(draft);
    expect(save.elimination_orders).toEqual({ jess: 1 });
    expect(save.elimination_details).toEqual({});
    expect(save.first_player_position).toBe(-1);

    const dragged = moveDraftFinish(draft, 1, 0);
    expect(dragged.order_known).toBe(true);
    expect(buildGameSave(dragged).elimination_orders).toEqual({ owen: 3, nathan: 2, jess: 1 });
  });

  it('makes whoever is dragged last the winner, and the old winner goes out', () => {
    const draft = moveDraftFinish(gameDraftFrom(game), 1, 2);
    expect(draftWinnerId(draft)).toBe('nathan');
    expect(draft.alt_win).toBe(false);
    expect(draft.out.nathan).toBeUndefined();
    expect(draft.out.jess).toBeNull();
    const save = buildGameSave(draft);
    expect(save.winner_player_id).toBe('nathan');
    expect(save.winner_deck_id).toBe('nathan-deck');
    expect(save.elimination_orders).toEqual({ owen: 3, jess: 2, nathan: 1 });
    expect(save.player_deck_pairs.every((pair) => !pair.is_alt_win)).toBe(true);
  });

  it('toggles how a player went out and who went first', () => {
    let draft = gameDraftFrom(game);
    draft = setDraftOut(draft, 'owen', { type: 'kill', by: 'nathan' });
    expect(draft.out.owen).toEqual({ type: 'kill', by: 'nathan' });
    draft = setDraftOut(draft, 'owen', { type: 'kill', by: 'nathan' });
    expect(draft.out.owen).toBeNull();
    expect(setDraftOut(draft, 'jess', { type: 'scoop' })).toBe(draft);
    draft = setDraftFirst(draft, 'nathan');
    expect(draft.first_player_id).toBeNull();
    draft = setDraftFirst(draft, 'owen');
    expect(buildGameSave(draft).first_player_position).toBe(2);
  });

  it('puts a new player in a seat in the place of the one who sat there', () => {
    const draft = setDraftSeat(gameDraftFrom(game), 0, newSeat('priya'));
    expect(draft.finish).toEqual(['owen', 'nathan', 'priya']);
    expect(draft.out.owen).toEqual({ type: 'kill', by: 'priya' });
    expect(buildGameSave(draft).winner_player_id).toBe('priya');
  });

  it('swaps seats when the player picked already sits elsewhere', () => {
    const draft = setDraftSeat(gameDraftFrom(game), 0, newSeat('owen', 'owen-deck'));
    expect(draft.seats.map((s) => s.player_id)).toEqual(['owen', 'nathan', 'jess']);
    expect(draft.finish).toEqual(['owen', 'nathan', 'jess']);
  });

  it('adds and removes players', () => {
    let draft = addDraftSeat(gameDraftFrom(game), newSeat('theo'));
    expect(draft.finish).toEqual(['theo', 'owen', 'nathan', 'jess']);
    expect(draftStory(draft)[0].place).toBe(4);
    draft = removeDraftSeat(draft, 0); // Jess, the winner, leaves
    expect(draftWinnerId(draft)).toBe('nathan');
    expect(draft.alt_win).toBe(false);
    expect(draft.out.owen).toEqual({ type: 'kill', by: null });
    expect(draft.out.nathan).toBeUndefined();
    expect(buildGameSave(draft).elimination_details.owen).toEqual({ elimination_type: 'kill' });
  });

  it('starts a new game empty, and the first player added stands last', () => {
    let draft = newGameDraft('2026-12-08', 'tnm');
    expect(draftReady(draft)).toBe(false);
    draft = addDraftSeat(draft, newSeat('ann'));
    draft = addDraftSeat(draft, newSeat('ben'));
    expect(draft.finish).toEqual(['ben', 'ann']);
    expect(draftReady(draft)).toBe(true);
    expect(draftReady({ ...draft, seats: [draft.seats[0], { ...draft.seats[1], deck_id: '' }] })).toBe(false);
    const save = buildGameSave(draft);
    expect(save.duration_seconds).toBeUndefined();
    expect(save.winner_player_id).toBe('ann');
  });
});

describe('admin words', () => {
  it('writes places, days and lengths', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd']);
    expect(adminGameDay('2026-12-04')).toBe('Fri Dec 4');
    expect(adminDateLabel('2026-12-04')).toBe('Fri, Dec 4');
    expect(lengthParts(5160)).toEqual({ hours: 1, minutes: 26 });
    expect(lengthParts(5200)).toEqual({ hours: 1, minutes: 26 });
    expect(lengthSeconds(1, 26)).toBe(5160);
    expect(lengthSeconds(0, 0)).toBeNull();
  });
});

describe('the admin tabs', () => {
  const pods = [{ id: 'tnm', name: 'Thursday Night Magic' }, { id: 'office', name: 'Office' }];
  const officeGame: AdminGame = {
    ...game,
    id: 'g2',
    pod_id: 'office',
    match_date: '2026-12-06',
    event_id: 'e1',
    winner_player_id: 'priya',
    winner_deck_id: 'priya-deck',
    players: [seat('priya', 'priya-deck', { is_winner: true }), seat('jess')],
  };

  it('lists games from every pod, newest first, with pod and event chips and a search', () => {
    const all = mergeGames([[game], [officeGame, game]]);
    expect(all.map((g) => g.id)).toEqual(['g2', 'g1']);
    // One pod's page: no chip for the pod
    expect(adminGameChips([], all).map((chip) => chip.label)).toEqual(['All', 'Events']);
    expect(adminGameChips(pods, all).map((chip) => chip.label)).toEqual(['All pods', 'Thursday Night Magic', 'Office', 'Events']);
    expect(filterAdminGames(all, { pod: 'tnm' }, '').map((g) => g.id)).toEqual(['g1']);
    expect(filterAdminGames(all, 'events', '').map((g) => g.id)).toEqual(['g2']);
    expect(filterAdminGames(all, 'all', 'PRIYA').map((g) => g.id)).toEqual(['g2']);
    expect(filterAdminGames(all, 'all', 'theo').map((g) => g.id)).toEqual([]);
    expect(filterAdminGames(all, 'all', 'nathan deck').map((g) => g.id)).toEqual(['g1']);
  });

  const players = [{ id: 'jess', name: 'Jess' }, { id: 'nathan', name: 'Nathan' }, { id: 'owen', name: 'Owen' }];
  const decks = [
    { id: 'jess-deck', name: 'Death Taxes Twice', player_id: 'jess', commander: 'Teysa Karlov' },
    { id: 'nathan-deck', name: 'Ninja Tax', player_id: 'nathan', commander: "Yuriko, the Tiger's Shadow" },
    { id: 'old', name: 'Token Tide', player_id: 'jess', commander: 'Rhys the Redeemed', disabled: true },
  ];

  it('groups decks as active and retired, the most played first', () => {
    const groups = adminDeckGroups(decks, players, { 'jess-deck': 22, 'nathan-deck': 30, old: 6 }, 'all', '');
    expect(groups.map((g) => [g.label, g.rows.map((r) => r.deck.name)])).toEqual([
      ['Active', ['Ninja Tax', 'Death Taxes Twice']],
      ['Retired', ['Token Tide']],
    ]);
    expect(groups[0].rows[1].sub).toBe('Jess · Teysa Karlov');
    expect(adminDeckGroups(decks, players, {}, 'nathan', '').map((g) => g.rows.length)).toEqual([1]);
    expect(adminDeckGroups(decks, players, {}, 'all', 'yuriko').map((g) => g.rows[0].deck.name)).toEqual(['Ninja Tax']);
    expect(adminDeckChips(decks, players).map((chip) => chip.label)).toEqual(['All', 'Jess', 'Nathan']);
  });

  it('counts a deck’s games and wins', () => {
    expect(adminDeckFigures({ games: 2, wins: 1 })).toEqual({ games: 2, wins: 1, winRate: '50%' });
    expect(adminDeckFigures(undefined)).toEqual({ games: 0, wins: 0, winRate: '–' });
  });

  it('lists players with their decks and games, the most games first', () => {
    const rows = adminPlayerRows(players, decks, { jess: 2, nathan: 1, owen: 1 }, '');
    expect(rows.map((row) => [row.player.name, row.sub])).toEqual([
      ['Jess', '2 decks · 2 games'],
      ['Nathan', '1 deck · 1 game'],
      ['Owen', '0 decks · 1 game'],
    ]);
    expect(adminPlayerRows(players, decks, {}, 'ow').map((row) => row.player.name)).toEqual(['Owen']);
  });
});

describe('a season of games', () => {
  const day = (match_date: string) => ({ match_date, players: [] });
  const games = [day('2026-12-04T00:00:00'), day('2026-10-01'), day('2026-09-30'), day('2025-05-01')];

  it('keeps the games from its first day to its last, both in', () => {
    expect(adminGamesIn(games, '2026-10-01', '2026-12-31').map((g) => g.match_date)).toEqual(['2026-12-04T00:00:00', '2026-10-01']);
    expect(adminGamesIn(games, null, '2026-09-30').length).toBe(2);
    expect(adminGamesIn(games, null, null).length).toBe(4);
  });

  it('stops loading once a page reaches back before the first day', () => {
    expect(reachesBefore(games.slice(0, 2), '2026-10-01')).toBe(false);
    expect(reachesBefore(games.slice(0, 3), '2026-10-01')).toBe(true);
    expect(reachesBefore(games, null)).toBe(false);
    expect(reachesBefore([], '2026-10-01')).toBe(false);
  });
});
