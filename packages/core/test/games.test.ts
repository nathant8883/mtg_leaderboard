import { describe, expect, it } from 'vitest';
import {
  buildMatchEdit,
  eventCardArt,
  eventChampion,
  eventDateBlock,
  eventDeckArt,
  eventDefaultSegment,
  eventIsLive,
  eventNextStep,
  eventPlayerPhoto,
  eventPodCount,
  eventPodName,
  eventPodSeats,
  eventPodWinner,
  eventScoreWord,
  eventSegments,
  eventStandings,
  filterGames,
  formatGameLength,
  gameArts,
  gameDateFigure,
  gameDayLabel,
  gameFilterChips,
  gamePlacings,
  gameStory,
  gameWinner,
  groupGamesByWeek,
  monthDay,
  mosaicRows,
  parseDay,
  startOfWeek,
  weekLabel,
  weekdayName,
  type EventLike,
  type EventRoundLike,
  type Game,
  type GameSeat,
} from '../src';

/** The day the design's screens were drawn on: a Sunday */
const TODAY = new Date(2026, 11, 6, 15, 30);

const ymd = (date: Date) => [date.getFullYear(), date.getMonth() + 1, date.getDate()];

function seat(id: string, extra: Partial<GameSeat> = {}): GameSeat {
  return {
    player_id: id,
    player_name: id[0].toUpperCase() + id.slice(1),
    deck_id: `deck-${id}`,
    deck_name: `${id}'s deck`,
    commander_image_url: `https://art.test/${id}.jpg`,
    is_winner: false,
    ...extra,
  };
}

function game(id: string, date: string, players: string[], winner = players[0], extra: Partial<Game> = {}): Game {
  return {
    id,
    match_date: date,
    winner_player_id: winner,
    players: players.map((player) => seat(player, { is_winner: player === winner })),
    ...extra,
  };
}

describe('parseDay', () => {
  it('reads the API date as a day on this device, not as UTC midnight', () => {
    expect(ymd(parseDay('2026-12-04')!)).toEqual([2026, 12, 4]);
    expect(parseDay('2026-12-04')!.getHours()).toBe(0);
  });

  it('ignores a time after the date', () => {
    expect(ymd(parseDay('2026-12-04T23:30:00')!)).toEqual([2026, 12, 4]);
    expect(ymd(parseDay('2026-01-01T00:00:00Z')!)).toEqual([2026, 1, 1]);
  });

  it('is null for anything that is not a date', () => {
    for (const value of [undefined, null, '', 'yesterday', '12/04/2026', '2026-13-01', '2026-02-31', '2026-00-10']) {
      expect(parseDay(value)).toBeNull();
    }
  });
});

describe('startOfWeek', () => {
  it('is the Monday on or before the day', () => {
    expect(ymd(startOfWeek(new Date(2026, 11, 6)))).toEqual([2026, 11, 30]); // Sunday
    expect(ymd(startOfWeek(new Date(2026, 11, 7)))).toEqual([2026, 12, 7]); // Monday
    expect(ymd(startOfWeek(new Date(2026, 11, 3, 22, 15)))).toEqual([2026, 11, 30]); // Thursday evening
    expect(ymd(startOfWeek(new Date(2027, 0, 1)))).toEqual([2026, 12, 28]); // across a year
  });
});

describe('monthDay, weekdayName', () => {
  it('writes a day the way the screens do', () => {
    expect(monthDay(new Date(2026, 11, 4))).toBe('Dec 4');
    expect(monthDay(new Date(2026, 0, 31))).toBe('Jan 31');
    expect(weekdayName(new Date(2026, 11, 4))).toBe('Friday');
    expect(weekdayName(new Date(2026, 11, 6))).toBe('Sunday');
  });
});

describe('formatGameLength', () => {
  it('writes lengths as the mocks do', () => {
    expect(formatGameLength(5191)).toBe('1h 26m');
    expect(formatGameLength(3000)).toBe('50m');
    expect(formatGameLength(3840)).toBe('1h 04m');
    expect(formatGameLength(3600)).toBe('1h 00m');
    expect(formatGameLength(2 * 3600 + 5 * 60 + 59)).toBe('2h 05m');
    expect(formatGameLength(60)).toBe('1m');
    expect(formatGameLength(119)).toBe('1m');
  });

  it('gives seconds to a game under a minute, so it is not "0m"', () => {
    expect(formatGameLength(45)).toBe('45s');
    expect(formatGameLength(59.9)).toBe('59s');
  });

  it('is null when no length was recorded', () => {
    for (const value of [undefined, null, 0, -5, NaN, Infinity]) expect(formatGameLength(value)).toBeNull();
  });
});

describe('gameWinner, gameArts', () => {
  it('finds the winner by the match\'s winner id', () => {
    const match = game('m', '2026-12-04', ['owen', 'jess', 'nathan'], 'jess');
    expect(gameWinner(match)?.player_id).toBe('jess');
  });

  it('falls back to the seat marked as winner, and to nobody', () => {
    const marked: Game = { match_date: '2026-12-04', players: [seat('owen'), seat('jess', { is_winner: true })] };
    expect(gameWinner(marked)?.player_id).toBe('jess');
    expect(gameWinner({ match_date: '2026-12-04', players: [seat('owen'), seat('jess')] })).toBeNull();
    expect(gameWinner({ match_date: '2026-12-04', players: [] })).toBeNull();
  });

  it('puts the winner\'s art first, then the others in seat order', () => {
    const match = game('m', '2026-12-04', ['owen', 'jess', 'nathan'], 'jess');
    expect(gameArts(match)).toEqual(['https://art.test/jess.jpg', 'https://art.test/owen.jpg', 'https://art.test/nathan.jpg']);
  });

  it('keeps a place for a deck with no art, and seat order when nobody won', () => {
    const match: Game = {
      match_date: '2026-12-04',
      players: [seat('owen', { commander_image_url: null }), seat('jess', { commander_image_url: undefined }), seat('nathan')],
    };
    expect(gameArts(match)).toEqual([null, null, 'https://art.test/nathan.jpg']);
  });
});

describe('gameFilterChips, filterGames', () => {
  const games = [
    game('a', '2026-12-04', ['jess', 'nathan', 'owen']),
    game('b', '2026-12-03', ['owen', 'priya', 'theo']),
    game('c', '2026-12-02', ['nathan', 'theo', 'priya', 'owen']),
    game('d', '2026-11-27', ['priya', 'jess', 'theo', 'nathan', 'owen']),
  ];

  it('offers All, Mine and the table sizes that were played, smallest first', () => {
    expect(gameFilterChips(games, 'nathan')).toEqual([
      { filter: 'all', label: 'All' },
      { filter: 'mine', label: 'Mine' },
      { filter: 3, label: '3 players' },
      { filter: 4, label: '4 players' },
      { filter: 5, label: '5 players' },
    ]);
  });

  it('has no Mine for a guest, for someone in none of the games, or for someone in all of them', () => {
    const filters = (id?: string | null) => gameFilterChips(games, id).map((chip) => chip.filter);
    expect(filters()).toEqual(['all', 3, 4, 5]);
    expect(filters(null)).toEqual(['all', 3, 4, 5]);
    expect(filters('kai')).toEqual(['all', 3, 4, 5]);
    expect(filters('owen')).toEqual(['all', 3, 4, 5]);
  });

  it('has no size chips when every game had the same number of players', () => {
    const fours = [game('a', '2026-12-04', ['a', 'b', 'c', 'd']), game('b', '2026-12-03', ['a', 'b', 'c', 'e'])];
    expect(gameFilterChips(fours, 'e')).toEqual([
      { filter: 'all', label: 'All' },
      { filter: 'mine', label: 'Mine' },
    ]);
    expect(gameFilterChips([], 'e')).toEqual([{ filter: 'all', label: 'All' }]);
  });

  it('counts two-player games as a size of their own', () => {
    const mixed = [game('a', '2026-12-04', ['a', 'b']), game('b', '2026-12-03', ['a', 'b', 'c'])];
    expect(gameFilterChips(mixed).map((chip) => chip.label)).toEqual(['All', '2 players', '3 players']);
  });

  it('filters by who played and by table size, keeping the order', () => {
    const ids = (list: Game[]) => list.map((item) => item.id);
    expect(ids(filterGames(games, 'all'))).toEqual(['a', 'b', 'c', 'd']);
    expect(ids(filterGames(games, 'mine', 'nathan'))).toEqual(['a', 'c', 'd']);
    expect(ids(filterGames(games, 'mine'))).toEqual([]);
    expect(ids(filterGames(games, 3))).toEqual(['a', 'b']);
    expect(ids(filterGames(games, 5))).toEqual(['d']);
    expect(ids(filterGames(games, 6))).toEqual([]);
  });

  it('returns a new list and leaves the games alone', () => {
    const all = filterGames(games, 'all');
    expect(all).not.toBe(games);
    expect(all).toEqual(games);
  });
});

describe('weekLabel', () => {
  const label = (y: number, m: number, d: number, today = TODAY) => weekLabel(startOfWeek(new Date(y, m - 1, d)), today);

  it('names this week and last week', () => {
    expect(label(2026, 12, 6)).toBe('This week');
    expect(label(2026, 11, 30)).toBe('This week');
    expect(label(2026, 11, 29)).toBe('Last week');
    expect(label(2026, 11, 23)).toBe('Last week');
  });

  it('gives an older week its days', () => {
    expect(label(2026, 11, 22)).toBe('Nov 16 – 22');
    expect(label(2026, 11, 3)).toBe('Nov 2 – 8');
  });

  it('writes both months when the week crosses one', () => {
    expect(label(2026, 10, 28)).toBe('Oct 26 – Nov 1');
  });

  it('adds the year to a week of another year', () => {
    expect(label(2025, 11, 20)).toBe('Nov 17 – 23, 2025');
    expect(label(2025, 10, 30)).toBe('Oct 27 – Nov 2, 2025');
  });

  it('writes both years when the week crosses one', () => {
    expect(label(2025, 12, 31)).toBe('Dec 29, 2025 – Jan 4, 2026');
    expect(label(2026, 1, 2)).toBe('Dec 29, 2025 – Jan 4, 2026');
  });

  it('labels a week still to come by its days', () => {
    expect(label(2026, 12, 9)).toBe('Dec 7 – 13');
  });

  it('counts weeks across a daylight-saving change', () => {
    // US clocks go back on 1 November 2026; the week before is still exactly one week away
    const today = new Date(2026, 10, 4, 12);
    expect(weekLabel(startOfWeek(new Date(2026, 9, 28)), today)).toBe('Last week');
    expect(weekLabel(startOfWeek(new Date(2026, 10, 2)), today)).toBe('This week');
  });
});

describe('groupGamesByWeek', () => {
  const games = [
    game('a', '2026-12-04', ['jess', 'nathan', 'owen']),
    game('b', '2026-12-02', ['owen', 'priya', 'theo']),
    game('c', '2026-11-30', ['nathan', 'theo', 'priya']),
    game('d', '2026-11-27', ['priya', 'jess', 'theo']),
    game('e', '2026-11-23', ['jess', 'theo', 'nathan']),
    game('f', '2026-11-22', ['theo', 'jess', 'nathan']),
    game('g', '2025-12-30', ['nathan', 'jess', 'owen']),
  ];

  it('puts games under their week, Monday to Sunday, newest week first as they came', () => {
    const weeks = groupGamesByWeek(games, TODAY);
    expect(weeks.map((week) => [week.label, week.games.map((item) => item.id)])).toEqual([
      ['This week', ['a', 'b', 'c']],
      ['Last week', ['d', 'e']],
      ['Nov 16 – 22', ['f']],
      ['Dec 29, 2025 – Jan 4, 2026', ['g']],
    ]);
    expect(weeks.map((week) => week.key)).toEqual(['2026-11-30', '2026-11-23', '2026-11-16', '2025-12-29']);
  });

  it('keeps one group per week even when the games arrive out of order', () => {
    const shuffled = [games[3], games[0], games[4], games[1]];
    expect(groupGamesByWeek(shuffled, TODAY).map((week) => [week.label, week.games.map((item) => item.id)])).toEqual([
      ['Last week', ['d', 'e']],
      ['This week', ['a', 'b']],
    ]);
  });

  it('gathers games with no readable date at their own heading', () => {
    const weeks = groupGamesByWeek([game('x', '', ['a', 'b']), game('y', 'soon', ['a', 'b'])], TODAY);
    expect(weeks).toEqual([{ key: 'undated', label: 'No date', games: [expect.objectContaining({ id: 'x' }), expect.objectContaining({ id: 'y' })] }]);
  });

  it('is empty for no games', () => {
    expect(groupGamesByWeek([], TODAY)).toEqual([]);
  });
});

describe('gameDayLabel', () => {
  it('is the weekday for a game of this week and the date for an older one', () => {
    expect(gameDayLabel('2026-12-03', TODAY)).toBe('Thu');
    expect(gameDayLabel('2026-12-06', TODAY)).toBe('Sun');
    expect(gameDayLabel('2026-11-30', TODAY)).toBe('Mon');
    expect(gameDayLabel('2026-11-29', TODAY)).toBe('Nov 29');
    expect(gameDayLabel('2026-11-27', TODAY)).toBe('Nov 27');
    expect(gameDayLabel('2025-12-04', TODAY)).toBe('Dec 4');
  });

  it('is empty when the date cannot be read', () => {
    expect(gameDayLabel('', TODAY)).toBe('');
  });
});

describe('gamePlacings', () => {
  it('lists the seats by finishing place, the winner first', () => {
    const match: Game = {
      match_date: '2026-12-04',
      winner_player_id: 'jess',
      players: [
        seat('owen', { elimination_order: 3 }),
        seat('jess', { elimination_order: 1, is_winner: true }),
        seat('nathan', { elimination_order: 2 }),
      ],
    };
    expect(gamePlacings(match).map(({ seat: s, place }) => [s.player_id, place])).toEqual([
      ['jess', 1],
      ['nathan', 2],
      ['owen', 3],
    ]);
  });

  it('an older game with only a winner has one place and the rest in seat order', () => {
    const match = game('m', '2025-10-01', ['owen', 'jess', 'nathan'], 'jess');
    expect(gamePlacings(match).map(({ seat: s, place }) => [s.player_id, place])).toEqual([
      ['jess', 1],
      ['owen', null],
      ['nathan', null],
    ]);
  });

  it('puts the players whose place was recorded ahead of those whose was not', () => {
    const match: Game = {
      match_date: '2026-12-04',
      winner_player_id: 'jess',
      players: [seat('owen'), seat('nathan', { elimination_order: 2 }), seat('jess', { is_winner: true }), seat('priya', { elimination_order: 0 })],
    };
    expect(gamePlacings(match).map(({ seat: s, place }) => [s.player_id, place])).toEqual([
      ['jess', 1],
      ['nathan', 2],
      ['owen', null],
      ['priya', null],
    ]);
  });

  it('the winner is first even if their own seat carries another place', () => {
    const match: Game = {
      match_date: '2026-12-04',
      winner_player_id: 'jess',
      players: [seat('owen', { elimination_order: 1 }), seat('jess', { elimination_order: 2 })],
    };
    expect(gamePlacings(match).map(({ seat: s, place }) => [s.player_id, place])).toEqual([
      ['jess', 1],
      ['owen', 1],
    ]);
  });

  it('with no winner, nobody is given first place', () => {
    const match: Game = { match_date: '2026-12-04', players: [seat('owen'), seat('jess')] };
    expect(gamePlacings(match).map(({ place }) => place)).toEqual([null, null]);
  });
});

describe('gameDateFigure', () => {
  it('is the day with its weekday', () => {
    expect(gameDateFigure('2026-12-04', TODAY)).toEqual({ value: 'Dec 4', label: 'Friday' });
  });

  it('carries the year for a game of another year', () => {
    expect(gameDateFigure('2025-12-04', TODAY)).toEqual({ value: 'Dec 4', label: 'Thursday, 2025' });
  });

  it('is null without a date', () => {
    expect(gameDateFigure('', TODAY)).toBeNull();
  });
});

describe('gameStory', () => {
  it('tells the story of a game that has one', () => {
    const match = {
      winner_player_id: 'jess',
      first_player_position: 0,
      players: [
        seat('owen', { elimination_order: 3, elimination_type: 'kill', eliminated_by_player_id: 'jess' }),
        seat('jess', { elimination_order: 1, is_winner: true }),
        seat('nathan', { elimination_order: 2, elimination_type: 'scoop' }),
      ],
    };
    expect(gameStory(match).map((step) => step.kind)).toEqual(['first', 'knockout', 'scoop', 'win']);
  });

  it('has nothing to tell when all that was recorded is who won', () => {
    expect(gameStory(game('m', '2025-10-01', ['owen', 'jess', 'nathan'], 'jess'))).toEqual([]);
    expect(gameStory(null)).toEqual([]);
  });

  it('who went first, or a place, is enough of a story', () => {
    const wentFirst = game('m', '2025-11-01', ['owen', 'jess'], 'jess', { first_player_position: 0 });
    expect(gameStory(wentFirst).map((step) => step.kind)).toEqual(['first', 'win']);
    const placed: Game = {
      match_date: '2025-11-01',
      winner_player_id: 'jess',
      players: [seat('jess', { is_winner: true, elimination_order: 1 }), seat('owen', { elimination_order: 2 })],
    };
    expect(gameStory(placed).map((step) => step.kind)).toEqual(['out', 'win']);
  });

  it('a winner with a knockout count is told even alone', () => {
    // Every other exit was a scoop: "No knockouts" is a recorded fact
    const scooped: Game = {
      match_date: '2026-12-04',
      winner_player_id: 'jess',
      players: [seat('jess', { is_winner: true }), seat('owen', { elimination_type: 'scoop' })],
    };
    expect(gameStory(scooped).map((step) => step.kind)).toEqual(['scoop', 'win']);
  });
});

describe('buildMatchEdit', () => {
  /** The game on the design's screens/match.html, as recorded */
  const MATCH: Game = {
    id: 'm1',
    match_date: '2026-12-04',
    winner_player_id: 'jess',
    winner_deck_id: 'teysa',
    first_player_position: 0,
    players: [
      seat('owen', { deck_id: 'breya', elimination_order: 3, elimination_type: 'kill', eliminated_by_player_id: 'jess' }),
      seat('jess', { deck_id: 'teysa', elimination_order: 1, is_winner: true }),
      seat('nathan', { deck_id: 'yuriko', elimination_order: 2, elimination_type: 'scoop' }),
    ],
  };
  const PAIRS = [
    { player_id: 'owen', deck_id: 'breya' },
    { player_id: 'jess', deck_id: 'teysa' },
    { player_id: 'nathan', deck_id: 'yuriko' },
  ];

  it('sends nothing when nothing changed', () => {
    expect(buildMatchEdit(MATCH, { pairs: PAIRS, winner_player_id: 'jess', match_date: '2026-12-04' })).toEqual({});
    // The order the form lists the players in is not a change
    expect(buildMatchEdit(MATCH, { pairs: [...PAIRS].reverse(), winner_player_id: 'jess', match_date: '2026-12-04' })).toEqual({});
  });

  it('a new date sends the date alone, so the seats and the story are not touched', () => {
    expect(buildMatchEdit(MATCH, { pairs: PAIRS, winner_player_id: 'jess', match_date: '2026-12-03' })).toEqual({ match_date: '2026-12-03' });
  });

  it('reads a recorded date that carries a time', () => {
    const stamped = { ...MATCH, match_date: '2026-12-04T00:00:00' };
    expect(buildMatchEdit(stamped, { pairs: PAIRS, winner_player_id: 'jess', match_date: '2026-12-04' })).toEqual({});
  });

  it('a change of deck keeps the recorded order, places and knockouts', () => {
    const pairs = [
      { player_id: 'nathan', deck_id: 'narset' },
      { player_id: 'jess', deck_id: 'teysa' },
      { player_id: 'owen', deck_id: 'breya' },
    ];
    expect(buildMatchEdit(MATCH, { pairs, winner_player_id: 'jess', match_date: '2026-12-04' })).toEqual({
      player_deck_pairs: [
        { player_id: 'owen', deck_id: 'breya' },
        { player_id: 'jess', deck_id: 'teysa' },
        { player_id: 'nathan', deck_id: 'narset' },
      ],
      winner_player_id: 'jess',
      winner_deck_id: 'teysa',
      elimination_orders: { owen: 3, jess: 1, nathan: 2 },
      elimination_details: {
        owen: { elimination_type: 'kill', eliminated_by_player_id: 'jess' },
        nathan: { elimination_type: 'scoop' },
      },
    });
  });

  it('the winner changing their own deck sends the new winning deck', () => {
    const pairs = PAIRS.map((pair) => (pair.player_id === 'jess' ? { ...pair, deck_id: 'marath' } : pair));
    const edit = buildMatchEdit(MATCH, { pairs, winner_player_id: 'jess', match_date: '2026-12-04' });
    expect(edit.winner_deck_id).toBe('marath');
    expect(edit.elimination_orders).toEqual({ owen: 3, jess: 1, nathan: 2 });
  });

  it('a new winner sends the seats without the recorded order: it is no longer that game', () => {
    expect(buildMatchEdit(MATCH, { pairs: PAIRS, winner_player_id: 'nathan', match_date: '2026-12-04' })).toEqual({
      player_deck_pairs: PAIRS,
      winner_player_id: 'nathan',
      winner_deck_id: 'yuriko',
    });
  });

  it('a change of who played sends the seats without the recorded order', () => {
    const pairs = [
      { player_id: 'priya', deck_id: 'zur' },
      { player_id: 'jess', deck_id: 'teysa' },
      { player_id: 'nathan', deck_id: 'yuriko' },
    ];
    expect(buildMatchEdit(MATCH, { pairs, winner_player_id: 'jess', match_date: '2026-12-05' })).toEqual({
      match_date: '2026-12-05',
      // Those who stay keep their seats; the newcomer sits after them
      player_deck_pairs: [
        { player_id: 'jess', deck_id: 'teysa' },
        { player_id: 'nathan', deck_id: 'yuriko' },
        { player_id: 'priya', deck_id: 'zur' },
      ],
      winner_player_id: 'jess',
      winner_deck_id: 'teysa',
    });
  });

  it('keeps "went first" on the same player when the seats before them change', () => {
    const jessFirst = { ...MATCH, first_player_position: 1 };
    const withoutOwen = PAIRS.filter((pair) => pair.player_id !== 'owen');
    const edit = buildMatchEdit(jessFirst, { pairs: withoutOwen, winner_player_id: 'jess', match_date: '2026-12-04' });
    expect(edit.player_deck_pairs).toEqual(withoutOwen);
    expect(edit.first_player_position).toBe(0);
  });

  it('leaves "went first" alone when its seat has not moved or its player has left', () => {
    const added = [...PAIRS, { player_id: 'priya', deck_id: 'zur' }];
    expect(buildMatchEdit(MATCH, { pairs: added, winner_player_id: 'jess', match_date: '2026-12-04' })).not.toHaveProperty('first_player_position');
    const withoutOwen = PAIRS.filter((pair) => pair.player_id !== 'owen');
    expect(buildMatchEdit(MATCH, { pairs: withoutOwen, winner_player_id: 'jess', match_date: '2026-12-04' })).not.toHaveProperty('first_player_position');
  });

  it('a knockout recorded without its type is carried as a kill; a place alone has no detail', () => {
    const older: Game = {
      match_date: '2026-12-04',
      winner_player_id: 'jess',
      players: [
        seat('jess', { deck_id: 'teysa', elimination_order: 1, is_winner: true }),
        seat('owen', { deck_id: 'breya', elimination_order: 3, eliminated_by_player_id: 'jess' }),
        seat('nathan', { deck_id: 'yuriko', elimination_order: 2 }),
        seat('theo', { deck_id: 'xenagos', elimination_type: 'kill' }),
      ],
    };
    const pairs = [
      { player_id: 'jess', deck_id: 'teysa' },
      { player_id: 'owen', deck_id: 'krenko' },
      { player_id: 'nathan', deck_id: 'yuriko' },
      { player_id: 'theo', deck_id: 'xenagos' },
    ];
    const edit = buildMatchEdit(older, { pairs, winner_player_id: 'jess', match_date: '2026-12-04' });
    expect(edit.elimination_orders).toEqual({ jess: 1, owen: 3, nathan: 2 });
    expect(edit.elimination_details).toEqual({
      owen: { elimination_type: 'kill', eliminated_by_player_id: 'jess' },
      theo: { elimination_type: 'kill' },
    });
  });

  it('a game with only a winner recorded sends no order when a deck changes', () => {
    const plain = game('m', '2025-10-01', ['owen', 'jess', 'nathan'], 'jess');
    const pairs = [
      { player_id: 'owen', deck_id: 'krenko' },
      { player_id: 'jess', deck_id: 'deck-jess' },
      { player_id: 'nathan', deck_id: 'deck-nathan' },
    ];
    const edit = buildMatchEdit(plain, { pairs, winner_player_id: 'jess', match_date: '2025-10-01' });
    expect(edit).toEqual({ player_deck_pairs: pairs, winner_player_id: 'jess', winner_deck_id: 'deck-jess' });
  });

  it('does not change the match', () => {
    const before = JSON.stringify(MATCH);
    buildMatchEdit(MATCH, { pairs: PAIRS.slice(1), winner_player_id: 'nathan', match_date: '2026-01-01' });
    expect(JSON.stringify(MATCH)).toBe(before);
  });
});

// ─── Events ─────────────────────────────────────────────────────

const art = (name: string) => `https://art.test/${name}.jpg`;

function standing(id: string, round_points: number[], wins = 0) {
  return {
    player_id: id,
    player_name: id[0].toUpperCase() + id.slice(1),
    total_points: round_points.reduce((sum, points) => sum + points, 0),
    wins,
    round_points,
  };
}

/** A finished three-round tournament of four, like the seeded Fall Brawl */
const FALL_BRAWL: EventLike = {
  name: 'Fall Brawl',
  event_type: 'tournament',
  status: 'completed',
  round_count: 3,
  current_round: 3,
  event_date: '2026-11-16',
  players: [
    { player_id: 'nathan', player_name: 'Nathan', avatar: 'N' },
    { player_id: 'jess', player_name: 'Jess', avatar: 'https://photos.test/jess.jpg' },
    { player_id: 'priya', player_name: 'Priya', avatar: 'P' },
    { player_id: 'theo', player_name: 'Theo', avatar: null },
  ],
  rounds: [
    {
      round_number: 1,
      pods: [
        {
          pod_index: 0,
          player_ids: ['nathan', 'jess', 'theo', 'priya'],
          match_id: 'match-1',
          match_status: 'completed',
          player_decks: {
            nathan: { deck_name: 'Extra Turns, Sorry', commander_image_url: art('narset') },
            jess: { deck_name: 'Death Taxes Twice', commander_image_url: art('teysa') },
            priya: { deck_name: 'Zur Thing', commander_image_url: art('zur') },
            theo: { deck_name: 'Hasty Fatties', commander_image_url: art('xenagos') },
          },
        },
      ],
      results: [
        { player_id: 'nathan', total: 4 },
        { player_id: 'jess', total: 3 },
        { player_id: 'priya', total: 2 },
        { player_id: 'theo', total: 1 },
      ],
    },
    {
      round_number: 2,
      pods: [
        {
          pod_index: 0,
          player_ids: ['nathan', 'jess', 'priya', 'theo'],
          match_id: 'match-2',
          match_status: 'completed',
          player_decks: {
            nathan: { deck_name: 'Ninja Tax', commander_image_url: art('yuriko') },
            jess: { deck_name: 'Counters Matter', commander_image_url: art('marath') },
            priya: { deck_name: 'Draw, Ping, Repeat', commander_image_url: art('niv') },
            theo: { deck_name: 'Riot Act', commander_image_url: '' },
          },
        },
      ],
      results: [
        { player_id: 'jess', total: 4 },
        { player_id: 'nathan', total: 3 },
        { player_id: 'theo', total: 2 },
        { player_id: 'priya', total: 1 },
      ],
    },
    {
      round_number: 3,
      pods: [
        {
          pod_index: 0,
          player_ids: ['jess', 'nathan', 'theo', 'priya'],
          match_id: 'match-3',
          match_status: 'completed',
          player_decks: {
            nathan: { deck_name: 'Kenrith Does Everything', commander_image_url: art('kenrith') },
            jess: { deck_name: 'Death Taxes Twice', commander_image_url: art('teysa') },
          },
        },
      ],
      results: [
        { player_id: 'nathan', total: 4 },
        { player_id: 'theo', total: 3 },
        { player_id: 'jess', total: 2 },
        { player_id: 'priya', total: 1 },
      ],
    },
  ],
  standings: [standing('nathan', [4, 3, 4], 2), standing('jess', [3, 4, 2], 1), standing('priya', [2, 1, 1]), standing('theo', [1, 2, 3])],
};

/** The same event before it starts: the rounds exist, with nobody seated */
const SETUP: EventLike = {
  ...FALL_BRAWL,
  name: 'Winter Cup',
  status: 'setup',
  current_round: 0,
  event_date: '2026-12-14',
  rounds: [1, 2, 3].map((round_number) => ({ round_number, pods: [], results: [] })),
  standings: FALL_BRAWL.standings.map((entry) => ({ ...entry, total_points: 0, wins: 0, round_points: [] })),
};

/** Round 2 being played: round 3 not yet seeded */
const ACTIVE: EventLike = {
  ...FALL_BRAWL,
  status: 'active',
  current_round: 2,
  rounds: [
    FALL_BRAWL.rounds[0],
    { ...FALL_BRAWL.rounds[1], pods: [{ ...FALL_BRAWL.rounds[1].pods[0], match_status: 'in_progress', match_id: null }], results: [] },
    { round_number: 3, pods: [], results: [] },
  ],
  standings: FALL_BRAWL.standings.map((entry) => ({
    ...entry,
    total_points: entry.round_points[0],
    round_points: entry.round_points.slice(0, 1),
  })),
};

describe('eventPlayerPhoto', () => {
  it('passes a picture\'s address through', () => {
    for (const src of ['https://lh3.googleusercontent.com/a/photo', 'http://127.0.0.1/p.png', 'data:image/png;base64,AAAA', 'blob:https://podpal.app/1', '/avatars/1.png']) {
      expect(eventPlayerPhoto(src)).toBe(src);
    }
  });

  it('a letter, an emoji or nothing is not a picture', () => {
    for (const value of ['J', 'j', 'NT', '?', '🔥', '', '  ', null, undefined, 'data:text/html,hi', 'javascript:alert(1)']) {
      expect(eventPlayerPhoto(value)).toBeNull();
    }
  });
});

describe('eventDateBlock, eventIsLive, pod words', () => {
  it('splits the event\'s date into the day and the month', () => {
    expect(eventDateBlock('2026-12-14')).toEqual({ day: '14', month: 'Dec' });
    expect(eventDateBlock('2026-11-06')).toEqual({ day: '6', month: 'Nov' });
    expect(eventDateBlock('')).toBeNull();
  });

  it('only a running event is live', () => {
    expect(['setup', 'active', 'completed', 'cancelled'].map((status) => eventIsLive({ status }))).toEqual([false, true, false, false]);
  });

  it('a tournament has pods of four, a draft matches of two', () => {
    const eight = { players: Array.from({ length: 8 }, (_, i) => ({ player_id: `p${i}`, player_name: `P${i}` })) };
    expect(eventPodName({ event_type: 'tournament' }, 0)).toBe('Pod 1');
    expect(eventPodName({ event_type: 'draft' }, 2)).toBe('Match 3');
    expect(eventPodCount({ event_type: 'tournament', ...eight })).toBe(2);
    expect(eventPodCount({ event_type: 'draft', ...eight })).toBe(4);
    expect(eventScoreWord({ event_type: 'tournament' })).toBe('Points');
    expect(eventScoreWord({ event_type: 'draft' })).toBe('Record');
  });
});

describe('eventStandings', () => {
  const rows = (event: Pick<EventLike, 'event_type' | 'standings'>, through?: number) =>
    eventStandings(event, through).map((row) => [row.rank, row.player_id, row.score]);

  it('ranks by points, best first', () => {
    expect(rows(FALL_BRAWL)).toEqual([
      [1, 'nathan', '11'],
      [2, 'jess', '9'],
      [3, 'theo', '6'],
      [4, 'priya', '4'],
    ]);
  });

  it('gives the standings as they stood after a round', () => {
    expect(rows(FALL_BRAWL, 1)).toEqual([
      [1, 'nathan', '4'],
      [2, 'jess', '3'],
      [3, 'priya', '2'],
      [4, 'theo', '1'],
    ]);
    expect(rows(FALL_BRAWL, 2)).toEqual([
      [1, 'nathan', '7'],
      [2, 'jess', '7'],
      [3, 'priya', '3'],
      [4, 'theo', '3'],
    ]);
    expect(rows(FALL_BRAWL, 3)).toEqual(rows(FALL_BRAWL));
    expect(rows(FALL_BRAWL, 9)).toEqual(rows(FALL_BRAWL));
  });

  it('players level on points keep the order the event lists them in', () => {
    expect(rows(SETUP).map((row) => row[1])).toEqual(['nathan', 'jess', 'priya', 'theo']);
    expect(rows(FALL_BRAWL, 0).map((row) => row[2])).toEqual(['0', '0', '0', '0']);
  });

  it('a round still being played counts the pods that are in', () => {
    const midRound = {
      event_type: 'tournament',
      standings: [standing('a', [4, 4]), standing('b', [3]), standing('c', [2, 1]), standing('d', [1])],
    };
    expect(rows(midRound, 2)).toEqual([
      [1, 'a', '8'],
      [2, 'b', '3'],
      [3, 'c', '3'],
      [4, 'd', '1'],
    ]);
  });

  it('a draft shows each player\'s record', () => {
    const draft = {
      event_type: 'draft',
      standings: [standing('a', [1, 0, 1], 2), standing('b', [0, 1, 1], 2), standing('c', [1, 1, 1], 3), standing('d', [0, 0, 0], 0)],
    };
    expect(rows(draft)).toEqual([
      [1, 'c', '3–0'],
      [2, 'a', '2–1'],
      [3, 'b', '2–1'],
      [4, 'd', '0–3'],
    ]);
    expect(rows(draft, 1)).toEqual([
      [1, 'a', '1–0'],
      [2, 'c', '1–0'],
      [3, 'b', '0–1'],
      [4, 'd', '0–1'],
    ]);
  });

  it('does not reorder the event\'s own standings', () => {
    const before = FALL_BRAWL.standings.map((entry) => entry.player_id);
    eventStandings(FALL_BRAWL);
    expect(FALL_BRAWL.standings.map((entry) => entry.player_id)).toEqual(before);
  });
});

describe('eventChampion', () => {
  it('is the top of a finished event\'s standings', () => {
    expect(eventChampion(FALL_BRAWL)).toMatchObject({ player_id: 'nathan', rank: 1, score: '11' });
  });

  it('is nobody until the event is completed', () => {
    expect(eventChampion(ACTIVE)).toBeNull();
    expect(eventChampion(SETUP)).toBeNull();
    expect(eventChampion({ ...FALL_BRAWL, status: 'cancelled' })).toBeNull();
    expect(eventChampion({ ...FALL_BRAWL, standings: [] })).toBeNull();
  });
});

describe('eventPodWinner, eventPodSeats', () => {
  it('the pod\'s winner is the player its results give the most points', () => {
    expect(eventPodWinner(FALL_BRAWL.rounds[0], FALL_BRAWL.rounds[0].pods[0])).toBe('nathan');
    expect(eventPodWinner(FALL_BRAWL.rounds[1], FALL_BRAWL.rounds[1].pods[0])).toBe('jess');
  });

  it('a pod that is not finished, or has no results, has no winner', () => {
    expect(eventPodWinner(ACTIVE.rounds[1], ACTIVE.rounds[1].pods[0])).toBeNull();
    expect(eventPodWinner({ results: [] }, FALL_BRAWL.rounds[0].pods[0])).toBeNull();
  });

  it('only counts the results of the pod\'s own players', () => {
    const round: Pick<EventRoundLike, 'results'> = {
      results: [
        { player_id: 'a', total: 4 },
        { player_id: 'b', total: 3 },
        { player_id: 'x', total: 4 },
        { player_id: 'y', total: 1 },
      ],
    };
    expect(eventPodWinner(round, { pod_index: 1, player_ids: ['x', 'y'], match_status: 'completed' })).toBe('x');
    expect(eventPodWinner(round, { pod_index: 0, player_ids: ['b', 'a'], match_status: 'completed' })).toBe('a');
  });

  it('seats a finished pod: names, the decks played there, the winner and the beaten', () => {
    const seats = eventPodSeats(FALL_BRAWL, FALL_BRAWL.rounds[1], FALL_BRAWL.rounds[1].pods[0]);
    expect(seats).toEqual([
      { player_id: 'nathan', player_name: 'Nathan', photo: null, art: art('yuriko'), deck_name: 'Ninja Tax', winner: false, beaten: true },
      { player_id: 'jess', player_name: 'Jess', photo: 'https://photos.test/jess.jpg', art: art('marath'), deck_name: 'Counters Matter', winner: true, beaten: false },
      { player_id: 'priya', player_name: 'Priya', photo: null, art: art('niv'), deck_name: 'Draw, Ping, Repeat', winner: false, beaten: true },
      { player_id: 'theo', player_name: 'Theo', photo: null, art: null, deck_name: 'Riot Act', winner: false, beaten: true },
    ]);
  });

  it('nobody is beaten in a pod still to be played, and a missing deck is no art', () => {
    const pod = { pod_index: 0, player_ids: ['nathan', 'ghost'], match_status: 'pending', player_decks: {} };
    expect(eventPodSeats(FALL_BRAWL, { results: [] }, pod)).toEqual([
      { player_id: 'nathan', player_name: 'Nathan', photo: null, art: null, deck_name: null, winner: false, beaten: false },
      { player_id: 'ghost', player_name: 'Unknown', photo: null, art: null, deck_name: null, winner: false, beaten: false },
    ]);
  });

  it('a draft seat falls back to the deck its player registered', () => {
    const draft = {
      players: FALL_BRAWL.players,
      draft_decks: [{ player_id: 'nathan', commander_image_url: art('draft-nathan') }, { player_id: 'jess' }],
    };
    const pod = { pod_index: 0, player_ids: ['nathan', 'jess'], match_status: 'pending' };
    expect(eventPodSeats(draft, { results: [] }, pod).map((s) => s.art)).toEqual([art('draft-nathan'), null]);
  });
});

describe('eventDeckArt', () => {
  it('is the deck the player played most recently in the event', () => {
    expect(eventDeckArt(FALL_BRAWL, 'nathan')).toBe(art('kenrith'));
    expect(eventDeckArt(FALL_BRAWL, 'jess')).toBe(art('teysa'));
    // No deck recorded in round 3, none with art in round 2: back to round 1
    expect(eventDeckArt(FALL_BRAWL, 'theo')).toBe(art('xenagos'));
    expect(eventDeckArt(FALL_BRAWL, 'priya')).toBe(art('niv'));
  });

  it('is null before the player has picked a deck', () => {
    expect(eventDeckArt(SETUP, 'nathan')).toBeNull();
    expect(eventDeckArt(FALL_BRAWL, 'nobody')).toBeNull();
  });

  it('in a draft, is the deck the player registered', () => {
    const draft = { rounds: SETUP.rounds, draft_decks: [{ player_id: 'nathan', commander_image_url: art('draft') }, { player_id: 'jess', commander_image_url: null }] };
    expect(eventDeckArt(draft, 'nathan')).toBe(art('draft'));
    expect(eventDeckArt(draft, 'jess')).toBeNull();
  });
});

describe('mosaicRows', () => {
  const tiles = (count: number) => Array.from({ length: count }, (_, i) => art(`t${i}`));

  it('is one row up to four tiles', () => {
    expect(mosaicRows([])).toEqual([]);
    expect(mosaicRows(tiles(1)).map((row) => row.length)).toEqual([1]);
    expect(mosaicRows(tiles(4)).map((row) => row.length)).toEqual([4]);
  });

  it('is two rows from five, the longer on top, and never more than eight tiles', () => {
    expect(mosaicRows(tiles(5)).map((row) => row.length)).toEqual([3, 2]);
    expect(mosaicRows(tiles(6)).map((row) => row.length)).toEqual([3, 3]);
    expect(mosaicRows(tiles(8)).map((row) => row.length)).toEqual([4, 4]);
    expect(mosaicRows(tiles(12)).map((row) => row.length)).toEqual([4, 4]);
  });

  it('shows a piece of art once', () => {
    expect(mosaicRows([art('a'), art('b'), art('a')])).toEqual([[art('a'), art('b')]]);
  });
});

describe('eventCardArt', () => {
  it('a finished event shows its champion\'s deck', () => {
    expect(eventCardArt(FALL_BRAWL)).toEqual({ kind: 'champion', src: art('kenrith') });
  });

  it('a running event is a mosaic of the decks its players brought', () => {
    expect(eventCardArt(ACTIVE)).toEqual({
      kind: 'mosaic',
      rows: [[art('yuriko'), art('marath'), art('niv'), art('xenagos')]],
    });
  });

  it('an event that has not started takes each player\'s art from the fallback', () => {
    expect(eventCardArt(SETUP)).toEqual({ kind: 'mosaic', rows: [] });
    const own: Record<string, string> = { nathan: art('narset'), jess: art('teysa'), theo: art('xenagos') };
    expect(eventCardArt(SETUP, (id) => own[id])).toEqual({ kind: 'mosaic', rows: [[art('narset'), art('teysa'), art('xenagos')]] });
  });

  it('the fallback only fills in for players with no deck in the event', () => {
    expect(eventCardArt(ACTIVE, () => art('other'))).toEqual(eventCardArt(ACTIVE));
  });

  it('the organiser\'s own picture heads the card in every state', () => {
    for (const event of [SETUP, ACTIVE, FALL_BRAWL]) {
      expect(eventCardArt({ ...event, custom_image: 'data:image/png;base64,AAAA' })).toEqual({ kind: 'image', src: 'data:image/png;base64,AAAA' });
    }
  });

  it('a cancelled event keeps its mosaic and has no champion', () => {
    expect(eventCardArt({ ...FALL_BRAWL, status: 'cancelled' }).kind).toBe('mosaic');
  });

  it('a champion with no art anywhere is a card with no picture', () => {
    const bare = { ...FALL_BRAWL, rounds: FALL_BRAWL.rounds.map((round) => ({ ...round, pods: round.pods.map((pod) => ({ ...pod, player_decks: {} })) })) };
    expect(eventCardArt(bare)).toEqual({ kind: 'champion', src: null });
  });
});

describe('eventSegments, eventDefaultSegment', () => {
  const shape = (event: EventLike) => eventSegments(event).map((segment) => [segment.value, segment.disabled]);

  it('an event that has not started has no segments', () => {
    expect(eventSegments(SETUP)).toEqual([]);
    expect(eventDefaultSegment(SETUP)).toBeNull();
  });

  it('a running event opens on the round being played; later rounds and the crown wait', () => {
    expect(shape(ACTIVE)).toEqual([
      [1, false],
      [2, false],
      [3, true],
      ['final', true],
    ]);
    expect(eventDefaultSegment(ACTIVE)).toBe(2);
  });

  it('a finished event opens on its final standings, with every round to look back on', () => {
    expect(shape(FALL_BRAWL)).toEqual([
      [1, false],
      [2, false],
      [3, false],
      ['final', false],
    ]);
    expect(eventDefaultSegment(FALL_BRAWL)).toBe('final');
  });

  it('a cancelled event keeps the rounds it reached and opens on the last of them', () => {
    const cancelled = { ...ACTIVE, status: 'cancelled' };
    expect(shape(cancelled)).toEqual([
      [1, false],
      [2, false],
      [3, true],
      ['final', true],
    ]);
    expect(eventDefaultSegment(cancelled)).toBe(2);
  });

  it('falls back to the last seeded round when the current one has no pods', () => {
    const odd = { ...ACTIVE, current_round: 3 };
    expect(eventDefaultSegment(odd)).toBe(2);
    expect(eventDefaultSegment({ ...ACTIVE, rounds: [] })).toBeNull();
  });
});

describe('eventNextStep', () => {
  const allIn = (event: EventLike, round: number): EventLike => ({
    ...event,
    current_round: round,
    rounds: event.rounds.map((r) =>
      r.round_number === round ? { ...FALL_BRAWL.rounds[round - 1] } : r,
    ),
  });

  it('nothing while a pod of the round is still out', () => {
    expect(eventNextStep(ACTIVE)).toBeNull();
  });

  it('seeds the next round once every pod is in', () => {
    expect(eventNextStep(allIn(ACTIVE, 2))).toBe('advance');
  });

  it('closes the event after the last round', () => {
    expect(eventNextStep(allIn(ACTIVE, 3))).toBe('complete');
  });

  it('nothing for an event that is not running', () => {
    expect(eventNextStep(SETUP)).toBeNull();
    expect(eventNextStep(FALL_BRAWL)).toBeNull();
    expect(eventNextStep({ ...allIn(ACTIVE, 2), status: 'cancelled' })).toBeNull();
  });
});
