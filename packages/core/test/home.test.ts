import { describe, expect, it } from 'vitest';
import {
  buildHomePulse,
  homeSeasonEvents,
  canManagePodMember,
  formatInviteCode,
  homeAgo,
  homeBalanceBars,
  homeBalanceWord,
  homeColourWord,
  homeDateBlock,
  homeDayLabel,
  homeDaysSince,
  homeEventArt,
  homeEventChampion,
  homeGameLength,
  homeGameRow,
  homeKnockouts,
  homeLastChange,
  homeLastGame,
  homeSeasonLine,
  homeStandings,
  homeTopDecks,
  inviteShareText,
  pickHomeEvent,
  podMemberRole,
  podPlayersLabel,
  type HomeEvent,
  type HomeMatch,
  type HomeSeat,
  type HomeStanding,
  type HomeStats,
} from '../src';

/** The day the design's screens show. */
const NOW = new Date(2026, 11, 6, 12, 0, 0);

const standing = (name: string, wins: number, extra: Partial<HomeStanding> = {}): HomeStanding => ({
  player_id: name.toLowerCase(),
  player_name: name,
  wins,
  ranked: true,
  elo: 1000,
  ...extra,
});

/** The pod on the design's home screen. */
const STANDINGS: HomeStanding[] = [
  standing('Jess', 13, { elo: 1032, elo_change: 14.6 }),
  standing('Priya', 9, { elo: 1007, elo_change: -7.2 }),
  standing('Nathan', 9, { elo: 998, elo_change: -0.3 }),
  standing('Theo', 6, { elo: 982 }),
  standing('Owen', 6, { elo: 980 }),
  standing('Kai', 0, { elo: 986, ranked: false }),
];

const STATS: HomeStats = {
  total_games: 43,
  last_game_date: '2026-12-04',
  most_games_player: { player_name: 'Owen', player_picture: 'https://photo.test/owen.jpg', games_played: 36 },
  most_played_deck: { deck_name: 'Extra Turns, Sorry', commander_image_url: 'https://art.test/narset.jpg', games_played: 17 },
  most_popular_color: { color: 'U', percentage: 31.3 },
  most_popular_identity: { colors: ['W', 'U', 'B'], name: 'Esper', count: 9 },
  rising_star: { player: { player_id: 'theo', player_name: 'Theo', custom_avatar: 'data:image/png;base64,theo' }, elo_gain: 42 },
  pod_balance: { score: 80, status: 'Healthy', unique_winners: 5 },
};

describe('days and lengths', () => {
  it('counts whole calendar days, at any hour', () => {
    expect(homeDaysSince('2026-12-04', NOW)).toBe(2);
    expect(homeDaysSince('2026-12-05', new Date(2026, 11, 6, 0, 5))).toBe(1);
    expect(homeDaysSince('2026-12-05', new Date(2026, 11, 6, 23, 55))).toBe(1);
    expect(homeDaysSince('2026-12-06T23:10:00', NOW)).toBe(0);
  });

  it('crosses months and years', () => {
    expect(homeDaysSince('2026-11-27', NOW)).toBe(9);
    expect(homeDaysSince('2025-12-06', NOW)).toBe(365);
  });

  it('is never negative and reads nothing from a bad date', () => {
    expect(homeDaysSince('2026-12-09', NOW)).toBe(0);
    expect(homeDaysSince(null, NOW)).toBeNull();
    expect(homeDaysSince('last week', NOW)).toBeNull();
    expect(homeDaysSince('2026-13-40', NOW)).toBeNull();
  });

  it('says how long ago, short', () => {
    expect(homeAgo(0)).toBe('today');
    expect(homeAgo(2)).toBe('2d');
    expect(homeAgo(13)).toBe('13d');
    expect(homeAgo(14)).toBe('2w');
    expect(homeAgo(62)).toBe('8w');
    expect(homeAgo(63)).toBe('2mo');
    expect(homeAgo(729)).toBe('24mo');
    expect(homeAgo(730)).toBe('2y');
    expect(homeAgo(-3)).toBe('today');
  });

  it("labels a game's day, with the year once it is another one", () => {
    expect(homeDayLabel('2026-11-27', NOW)).toBe('Nov 27');
    expect(homeDayLabel('2025-11-27', NOW)).toBe('Nov 27, 2025');
    expect(homeDayLabel(undefined, NOW)).toBe('');
  });

  it("splits an event's date into its block", () => {
    expect(homeDateBlock('2026-12-14')).toEqual({ day: '14', month: 'Dec' });
    expect(homeDateBlock('2026-01-03T10:00:00')).toEqual({ day: '3', month: 'Jan' });
    expect(homeDateBlock('')).toBeNull();
  });

  it("writes a game's length", () => {
    expect(homeGameLength(5191)).toBe('1h 26m');
    expect(homeGameLength(3600)).toBe('1h 0m');
    expect(homeGameLength(3048)).toBe('50m');
    expect(homeGameLength(20)).toBe('1m');
    expect(homeGameLength(0)).toBeNull();
    expect(homeGameLength(undefined)).toBeNull();
  });
});

describe('standings', () => {
  it('puts the first three placed players on the podium and the rest under it', () => {
    const { podium, rest } = homeStandings(STANDINGS);
    expect(podium.map((p) => p.player_name)).toEqual(['Jess', 'Priya', 'Nathan']);
    expect(rest.map((p) => p.player_name)).toEqual(['Theo', 'Owen']);
  });

  it('leaves out players who are not placed yet, wherever they sit in the list', () => {
    const mixed = [standing('Kai', 0, { ranked: false }), ...STANDINGS.slice(0, 2)];
    expect(homeStandings(mixed).podium.map((p) => p.player_name)).toEqual(['Jess', 'Priya']);
    expect(homeStandings(mixed).rest).toEqual([]);
    expect(homeStandings(null)).toEqual({ podium: [], rest: [] });
  });

  it('rounds the last change and shows none for nothing', () => {
    expect(homeLastChange(14.6)).toBe(15);
    expect(homeLastChange(-7.2)).toBe(-7);
    expect(homeLastChange(-0.3)).toBeNull();
    expect(homeLastChange(0)).toBeNull();
    expect(homeLastChange(null)).toBeNull();
    expect(homeLastChange(Number.NaN)).toBeNull();
  });

  it("draws the balance bars from each winner's wins, tallest first", () => {
    expect(homeBalanceBars(STANDINGS)).toEqual([1, 9 / 13, 9 / 13, 6 / 13, 6 / 13]);
    expect(homeBalanceBars([{ wins: 2 }, { wins: 8 }, { wins: 0 }])).toEqual([1, 0.25]);
  });

  it('has no bars without a win, and keeps to the room the card has', () => {
    expect(homeBalanceBars([{ wins: 0 }])).toEqual([]);
    expect(homeBalanceBars(undefined)).toEqual([]);
    const many = Array.from({ length: 12 }, (_, i) => ({ wins: 12 - i }));
    expect(homeBalanceBars(many)).toHaveLength(8);
    expect(homeBalanceBars(many, 3)).toEqual([1, 11 / 12, 10 / 12]);
  });
});

describe('the stats strip', () => {
  it('builds the seven cards in order', () => {
    const cards = buildHomePulse(STATS, STANDINGS, NOW);
    expect(cards.map((card) => card.key)).toEqual([
      'games',
      'most-games',
      'most-played-deck',
      'pod-balance',
      'climbing',
      'top-colour',
      'top-identity',
    ]);
    expect(cards.map((card) => card.title)).toEqual([
      'Games',
      'Most games',
      'Most played deck',
      'Pod balance',
      'Climbing',
      'Top colour',
      'Top identity',
    ]);
  });

  it('fills each card from the stats', () => {
    const [games, most, deck, balance, climbing, colour, identity] = buildHomePulse(STATS, STANDINGS, NOW);
    expect(games).toMatchObject({ kind: 'figure', value: 43, foot: { before: 'Last one ', strong: '2d', after: ' ago' } });
    expect(most).toMatchObject({ kind: 'avatar', name: 'Owen', src: 'https://photo.test/owen.jpg', value: 36, foot: 'Owen' });
    expect(deck).toMatchObject({
      kind: 'art',
      art: 'https://art.test/narset.jpg',
      headline: 'Extra Turns, Sorry',
      foot: { strong: 17, after: ' games' },
    });
    expect(balance).toMatchObject({
      kind: 'balance',
      headline: 'Even',
      bars: [1, 9 / 13, 9 / 13, 6 / 13, 6 / 13],
      foot: { before: 'Wins spread across ', strong: 5 },
    });
    expect(climbing).toMatchObject({ kind: 'climbing', name: 'Theo', src: 'data:image/png;base64,theo', value: 42, foot: 'Theo, last 30 games' });
    expect(colour).toMatchObject({ kind: 'mana', color: 'U', value: 31.3, suffix: '%', foot: 'of decks play blue' });
    expect(identity).toMatchObject({ kind: 'identity', headline: 'Esper', colors: ['W', 'U', 'B'], foot: { strong: 9, after: ' decks' } });
  });

  it('says a game today is today, and one deck is a deck', () => {
    const cards = buildHomePulse(
      { ...STATS, last_game_date: '2026-12-06', most_popular_identity: { colors: ['R'], name: 'Mono-Red', count: 1 } },
      STANDINGS,
      NOW,
    );
    expect(cards[0].foot).toEqual({ before: 'Last one ', strong: 'today' });
    expect(cards[cards.length - 1].foot).toEqual({ strong: 1, after: ' deck' });
  });

  it('leaves out every card whose data is missing', () => {
    expect(buildHomePulse(null, STANDINGS, NOW)).toEqual([]);
    const bare: HomeStats = { total_games: 3, last_game_date: null };
    const cards = buildHomePulse(bare, [], NOW);
    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({ key: 'games', value: 3 });
    expect(cards[0].foot).toBeUndefined();
  });

  it('has no cards for a pod with no games and no decks', () => {
    expect(
      buildHomePulse(
        {
          total_games: 0,
          last_game_date: null,
          most_games_player: null,
          most_played_deck: null,
          most_popular_color: null,
          most_popular_identity: null,
          rising_star: null,
          pod_balance: null,
        },
        [],
        NOW,
      ),
    ).toEqual([]);
  });

  it('drops a balance with no score, a climb that is not one, and a colour that is not one', () => {
    const cards = buildHomePulse(
      {
        ...STATS,
        pod_balance: { score: 0, status: 'Dominated', unique_winners: 1 },
        rising_star: { player: { player_name: 'Theo' }, elo_gain: 0 },
        most_popular_color: { color: 'X', percentage: 50 },
      },
      STANDINGS,
      NOW,
    );
    expect(cards.map((card) => card.key)).toEqual(['games', 'most-games', 'most-played-deck', 'top-identity']);
  });

  it('keeps the balance card when the standings have not loaded, without bars', () => {
    const balance = buildHomePulse(STATS, undefined, NOW).find((card) => card.key === 'pod-balance');
    expect(balance).toMatchObject({ bars: [], headline: 'Even' });
  });

  it("words the API's balance statuses and colours", () => {
    expect(homeBalanceWord('Healthy')).toBe('Even');
    expect(homeBalanceWord('Uneven')).toBe('Uneven');
    expect(homeBalanceWord('Dominated')).toBe('Dominated');
    expect(homeBalanceWord('Something new')).toBe('Something new');
    expect(homeColourWord('g')).toBe('green');
    expect(homeColourWord('C')).toBe('colourless');
    expect(homeColourWord('?')).toBe('');
  });
});

const seat = (id: string, name: string, extra: Partial<HomeSeat> = {}): HomeSeat => ({
  player_id: id,
  player_name: name,
  deck_name: `${name}'s deck`,
  commander_image_url: `https://art.test/${id}.jpg`,
  is_winner: false,
  ...extra,
});

/** The latest game of the design's pod: Jess wins, Owen out to Jess, Nathan scooped. */
const LAST: HomeMatch = {
  id: 'm1',
  winner_player_id: 'jess',
  match_date: '2026-12-04',
  duration_seconds: 5191,
  players: [
    seat('owen', 'Owen', { elimination_order: 3, elimination_type: 'kill', eliminated_by_player_id: 'jess', elo_change: -5.4 }),
    seat('jess', 'Jess', { elimination_order: 1, is_winner: true, elo_change: 14.4 }),
    seat('nathan', 'Nathan', { elimination_order: 2, elimination_type: 'scoop', elo_change: -9 }),
  ],
};

describe('the last game', () => {
  it('leads with the winner and orders the others by place', () => {
    const game = homeLastGame(LAST, NOW)!;
    expect(game.id).toBe('m1');
    expect(game.winner?.player_name).toBe('Jess');
    expect(game.others.map((s) => s.player_name)).toEqual(['Nathan', 'Owen']);
    expect(game.change).toBe(14);
    expect(game.length).toBe('1h 26m');
    expect(game.knockouts).toBe(1);
    expect(game.ago).toBe('2d');
  });

  it('keeps seat order where places were not recorded', () => {
    const game = homeLastGame(
      {
        winner_player_id: 'b',
        match_date: '2026-12-06',
        players: [seat('a', 'A'), seat('b', 'B', { is_winner: true }), seat('c', 'C', { elimination_order: 2 }), seat('d', 'D')],
      },
      NOW,
    )!;
    expect(game.others.map((s) => s.player_name)).toEqual(['C', 'A', 'D']);
    expect(game.ago).toBe('today');
    expect(game.length).toBeNull();
    expect(game.change).toBeNull();
    expect(game.knockouts).toBeNull();
  });

  it('finds the winner by flag when the match names none', () => {
    const game = homeLastGame({ players: [seat('a', 'A'), seat('b', 'B', { is_winner: true })] }, NOW)!;
    expect(game.winner?.player_name).toBe('B');
    expect(game.ago).toBe('');
  });

  it('is nothing without a match', () => {
    expect(homeLastGame(null, NOW)).toBeNull();
    expect(homeLastGame({ players: [] }, NOW)).toBeNull();
  });

  it('counts knockouts only from what the game recorded', () => {
    expect(homeKnockouts(LAST)).toBe(1);
    // A killer recorded without the type still counts
    expect(
      homeKnockouts({
        winner_player_id: 'a',
        players: [seat('a', 'A'), seat('b', 'B', { eliminated_by_player_id: 'a' }), seat('c', 'C', { elimination_type: 'kill' })],
      }),
    ).toBe(2);
    // Everyone scooped: a game known to have no knockouts
    expect(
      homeKnockouts({
        winner_player_id: 'a',
        players: [seat('a', 'A'), seat('b', 'B', { elimination_type: 'scoop' }), seat('c', 'C', { elimination_type: 'Scoop' })],
      }),
    ).toBe(0);
    // An older game with places only: not known
    expect(homeKnockouts({ winner_player_id: 'a', players: [seat('a', 'A'), seat('b', 'B', { elimination_order: 2 })] })).toBeNull();
    expect(homeKnockouts(null)).toBeNull();
  });

  it('turns a game into its row', () => {
    const row = homeGameRow(LAST, NOW);
    expect(row).toMatchObject({ id: 'm1', day: 'Dec 4', players: 3 });
    expect(row.winner?.deck_name).toBe("Jess's deck");
  });
});

describe('decks', () => {
  it('takes the placed decks from the head of the leaderboard', () => {
    const decks = [
      { name: 'a', ranked: true },
      { name: 'b', ranked: false },
      { name: 'c', ranked: true },
      { name: 'd', ranked: true },
      { name: 'e', ranked: true },
    ];
    expect(homeTopDecks(decks).map((d) => d.name)).toEqual(['a', 'c', 'd']);
    expect(homeTopDecks(decks, 2).map((d) => d.name)).toEqual(['a', 'c']);
    expect(homeTopDecks(null)).toEqual([]);
  });
});

const event = (id: string, status: string, date: string, extra: Partial<HomeEvent> = {}): HomeEvent => ({
  id,
  name: id,
  status,
  event_date: date,
  players: [
    { player_id: 'jess', player_name: 'Jess' },
    { player_id: 'nathan', player_name: 'Nathan' },
  ],
  ...extra,
});

describe('events', () => {
  it('shows the live event before anything else', () => {
    const picked = pickHomeEvent([
      event('next', 'setup', '2026-12-14'),
      event('live', 'active', '2026-12-06'),
      event('done', 'completed', '2026-11-16'),
    ]);
    expect(picked).toMatchObject({ state: 'live', event: { id: 'live' } });
  });

  it('otherwise the next one coming, soonest first', () => {
    const picked = pickHomeEvent([
      event('later', 'setup', '2027-01-10'),
      event('sooner', 'setup', '2026-12-14'),
      event('done', 'completed', '2026-11-16'),
    ]);
    expect(picked).toMatchObject({ state: 'next', event: { id: 'sooner' } });
  });

  it('otherwise the last one finished', () => {
    const picked = pickHomeEvent([
      event('older', 'completed', '2026-09-01'),
      event('newer', 'completed', '2026-11-16'),
      event('off', 'cancelled', '2026-12-01'),
    ]);
    expect(picked).toMatchObject({ state: 'last', event: { id: 'newer' } });
  });

  it('is nothing for a pod with no events, or only cancelled ones', () => {
    expect(pickHomeEvent([])).toBeNull();
    expect(pickHomeEvent(null)).toBeNull();
    expect(pickHomeEvent([event('off', 'cancelled', '2026-12-01')])).toBeNull();
  });

  const DECKS = [
    { player_id: 'jess', commander_image_url: 'jess-1' },
    { player_id: 'priya', commander_image_url: 'priya-1' },
    { player_id: 'nathan', commander_image_url: 'nathan-1' },
    { player_id: 'jess', commander_image_url: 'jess-2' },
    { player_id: 'nathan', commander_image_url: null },
    { player_id: 'nathan', commander_image_url: 'nathan-2' },
  ];

  it("gives an event that has not started its players' best decks, then their others", () => {
    expect(homeEventArt(event('next', 'setup', '2026-12-14'), DECKS)).toEqual(['jess-1', 'nathan-1', 'jess-2', 'nathan-2']);
    expect(homeEventArt(event('next', 'setup', '2026-12-14'), DECKS, 2)).toEqual(['jess-1', 'nathan-1']);
  });

  it('leads with the decks played in the event, latest round first, no picture twice', () => {
    const played = event('live', 'active', '2026-12-06', {
      rounds: [
        { pods: [{ player_decks: { jess: { commander_image_url: 'r1-jess' }, nathan: { commander_image_url: 'nathan-1' } } }] },
        { pods: [{ player_decks: { jess: { commander_image_url: 'r2-jess' }, nathan: null } }, { player_decks: null }] },
      ],
    });
    expect(homeEventArt(played, DECKS)).toEqual(['r2-jess', 'r1-jess', 'nathan-1', 'jess-1']);
  });

  it('has no art when there is none to be had', () => {
    expect(homeEventArt(event('next', 'setup', '2026-12-14', { players: [] }), DECKS)).toEqual([]);
    expect(homeEventArt(event('next', 'setup', '2026-12-14'), undefined)).toEqual([]);
  });

  it('names the champion of a finished event only', () => {
    const standings = [
      { player_id: 'nathan', player_name: 'Nathan' },
      { player_id: 'jess', player_name: 'Jess' },
    ];
    expect(homeEventChampion(event('done', 'completed', '2026-11-16', { standings }))).toBe('Nathan');
    expect(homeEventChampion(event('live', 'active', '2026-12-06', { standings }))).toBeNull();
    expect(homeEventChampion(event('done', 'completed', '2026-11-16'))).toBeNull();
  });
});

describe('the season line', () => {
  const S1 = { number: 1, start: '2026-10-01', end: '2026-12-31', days_remaining: 26 };
  const FOUNDER = { number: 0, start: '2000-01-01', end: '2026-09-30', days_remaining: 0 };

  it('shows the current season with how far in it is and the days left', () => {
    const line = homeSeasonLine('current', S1, [S1, FOUNDER])!;
    expect(line.name).toBe('S1');
    expect(line.left).toBe('26d');
    expect(line.daysLeft).toBe(26);
    // 92 days in the quarter, 26 left
    expect(line.progress).toBeCloseTo(66 / 92, 6);
  });

  it('treats the current season picked by number the same', () => {
    expect(homeSeasonLine(1, S1, [S1, FOUNDER])).toEqual(homeSeasonLine('current', S1, [S1, FOUNDER]));
  });

  it('shows a past season as finished', () => {
    expect(homeSeasonLine(0, S1, [S1, FOUNDER])).toEqual({ name: "Founder's", progress: 1, left: null, daysLeft: null });
  });

  it('shows all time as all time', () => {
    expect(homeSeasonLine('all', S1, [S1, FOUNDER])).toEqual({ name: 'All time', progress: 1, left: null, daysLeft: null });
  });

  it('is nothing until the seasons are known', () => {
    expect(homeSeasonLine('current', null, [])).toBeNull();
    expect(homeSeasonLine(7, S1, [S1, FOUNDER])).toBeNull();
  });

  it('keeps progress between nothing and all of it', () => {
    expect(homeSeasonLine('current', { ...S1, days_remaining: 500 }, [])!.progress).toBe(0);
    expect(homeSeasonLine('current', { ...S1, days_remaining: -4 }, [])!.progress).toBe(1);
    expect(homeSeasonLine('current', { ...S1, start: 'soon' }, [])!.progress).toBe(0);
  });
});

describe('pods', () => {
  it('counts players in words', () => {
    expect(podPlayersLabel(6)).toBe('6 players');
    expect(podPlayersLabel(1)).toBe('1 player');
    expect(podPlayersLabel(0)).toBe('0 players');
  });

  it('formats an invite code as it is typed', () => {
    expect(formatInviteCode('k')).toBe('K');
    expect(formatInviteCode('ktr')).toBe('KTR');
    expect(formatInviteCode('ktr4')).toBe('KTR-4');
    expect(formatInviteCode('ktr492')).toBe('KTR-492');
    expect(formatInviteCode(' ktr-492 ')).toBe('KTR-492');
    expect(formatInviteCode('KTR-')).toBe('KTR');
    expect(formatInviteCode('')).toBe('');
    expect(formatInviteCode(null)).toBe('');
  });

  it('cuts nothing off a code that is too long', () => {
    expect(formatInviteCode('ktr4925x')).toBe('KTR-4925X');
  });

  it('writes what Share sends', () => {
    expect(inviteShareText('Thursday Night Magic', 'KTR-492')).toBe('Join Thursday Night Magic on PodPal with invite code KTR-492');
  });

  it("names a member's role", () => {
    expect(podMemberRole({ player_id: 'a', is_creator: true, is_admin: true })).toBe('Creator');
    expect(podMemberRole({ player_id: 'a', is_admin: true })).toBe('Admin');
    expect(podMemberRole({ player_id: 'a' })).toBeNull();
  });

  it('lets an admin manage anyone but themselves and the creator', () => {
    const jess = { player_id: 'jess' };
    expect(canManagePodMember(jess, 'nathan', true)).toBe(true);
    expect(canManagePodMember({ player_id: 'jess', is_admin: true }, 'nathan', true)).toBe(true);
    expect(canManagePodMember(jess, 'nathan', false)).toBe(false);
    expect(canManagePodMember(jess, 'jess', true)).toBe(false);
    expect(canManagePodMember({ player_id: 'owen', is_creator: true }, 'nathan', true)).toBe(false);
  });
});

describe('homeSeasonEvents', () => {
  const event = (id: string, event_date: string | null) => ({ id, name: id, status: 'completed', event_date });
  const events = [
    event('founders', '2026-09-20'),
    event('s1-start', '2026-10-01'),
    event('s1-late', '2026-12-31T21:00:00'),
    event('s2', '2027-01-01'),
    event('undated', null),
  ];

  it('keeps the current season only', () => {
    expect(homeSeasonEvents(events, 'current', 1).map((e) => e.id)).toEqual(['s1-start', 's1-late', 'undated']);
  });

  it('keeps a chosen past season, including the Founders Season before season 1', () => {
    expect(homeSeasonEvents(events, 0, 1).map((e) => e.id)).toEqual(['founders', 'undated']);
    expect(homeSeasonEvents(events, 2, 1).map((e) => e.id)).toEqual(['s2', 'undated']);
  });

  it('keeps everything for all seasons, or when the current season is not known yet', () => {
    expect(homeSeasonEvents(events, 'all', 1)).toHaveLength(5);
    expect(homeSeasonEvents(events, 'current', null)).toHaveLength(5);
    expect(homeSeasonEvents(null, 'current', 1)).toEqual([]);
  });
});
