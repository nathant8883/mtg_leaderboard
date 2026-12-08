import { describe, expect, it, vi } from 'vitest';
import {
  profileFavorites,
  MIN_GAMES_TO_RANK,
  badgeDestination,
  badgeSheetFigures,
  bestDeck,
  buildBadges,
  createRequestCache,
  deckStandings,
  eloSeries,
  headToHead,
  monthLabel,
  playerGames,
  playerStandings,
  profileFigures,
  recapShareText,
  rivals,
  seasonChampion,
  seasonProgress,
  shortDate,
  suggestDeckName,
  winRateOf,
  type ChampionAward,
  type MatchupsInput,
  type ProfileGameMatch,
} from '../src';

describe('winRateOf', () => {
  it('is wins as a share of games', () => {
    expect(winRateOf(6, 17)).toBeCloseTo(35.29, 2);
    expect(winRateOf(0, 5)).toBe(0);
  });

  it('is null with no games or no record', () => {
    expect(winRateOf(0, 0)).toBeNull();
    expect(winRateOf(null, 4)).toBeNull();
    expect(winRateOf(2, undefined)).toBeNull();
  });
});

describe('profileFigures', () => {
  it('gives Elo, Wins, Games and Win rate, each with its word', () => {
    expect(profileFigures({ elo: 997.6, wins: 9, games: 34 })).toEqual([
      { key: 'elo', label: 'Elo', value: '998' },
      { key: 'wins', label: 'Wins', value: '9' },
      { key: 'games', label: 'Games', value: '34' },
      { key: 'winRate', label: 'Win rate', value: '26%' },
    ]);
  });

  it('works the rate out from the record, not from a rate that was already rounded', () => {
    // 9 of 34 is 26.47%: the API sends 26.5, which rounds to 27
    expect(profileFigures({ wins: 9, games: 34, winRate: 26.5 })[3].value).toBe('26%');
  });

  it('takes the given rate when there is no record to work from', () => {
    expect(profileFigures({ winRate: 61.2 })[3].value).toBe('61%');
  });

  it('draws a dash for what is not known', () => {
    expect(profileFigures({ elo: null, wins: 0, games: 0 }).map((figure) => figure.value)).toEqual(['—', '0', '0', '—']);
    expect(profileFigures({ wins: 0, games: 0, winRate: 0 })[3].value).toBe('0%');
  });
});

/** `GET /pod-dynamics/matchups` as the design's player.html has it: Nathan 4, Jess 7 */
const MATCHUPS: MatchupsInput = {
  players: [
    { id: 'owen', name: 'Owen' },
    { id: 'jess', name: 'Jess' },
    { id: 'nathan', name: 'Nathan' },
    { id: 'theo', name: 'Theo' },
    { id: 'kai', name: 'Kai' },
  ],
  matchups: {
    nathan: {
      owen: { wins: 5, losses: 4, games: 27 },
      jess: { wins: 4, losses: 7, games: 26 },
      theo: { wins: 8, losses: 5, games: 27 },
      kai: { wins: 0, losses: 0, games: 0 },
    },
    jess: { nathan: { wins: 7, losses: 4, games: 26 } },
  },
};

describe('headToHead', () => {
  it("reads one player's record against another", () => {
    expect(headToHead(MATCHUPS.matchups, 'nathan', 'jess')).toEqual({ mine: 4, theirs: 7, games: 26 });
    expect(headToHead(MATCHUPS.matchups, 'jess', 'nathan')).toEqual({ mine: 7, theirs: 4, games: 26 });
  });

  it('is null without a line for the pair, for yourself, and without data', () => {
    expect(headToHead(MATCHUPS.matchups, 'nathan', 'priya')).toBeNull();
    expect(headToHead(MATCHUPS.matchups, 'nathan', 'nathan')).toBeNull();
    expect(headToHead(null, 'nathan', 'jess')).toBeNull();
    expect(headToHead(MATCHUPS.matchups, null, 'jess')).toBeNull();
  });
});

describe('rivals', () => {
  it('lists everyone played with, most games together first, then by name', () => {
    expect(rivals(MATCHUPS, 'nathan').map((rival) => [rival.name, rival.mine, rival.theirs])).toEqual([
      ['Owen', 5, 4],
      ['Theo', 8, 5],
      ['Jess', 4, 7],
    ]);
  });

  it('is empty for a guest and for missing data', () => {
    expect(rivals(MATCHUPS, null)).toEqual([]);
    expect(rivals(null, 'nathan')).toEqual([]);
    expect(rivals({}, 'nathan')).toEqual([]);
  });
});

describe('playerStandings', () => {
  const players = [
    { name: 'Jess', ranked: true, games_played: 35 },
    { name: 'Priya', ranked: true, games_played: 35 },
    { name: 'Kai', ranked: false, games_played: 2 },
    { name: 'Nathan', ranked: true, games_played: 34 },
    { name: 'Mo', ranked: false, games_played: 2 },
    { name: 'Zed', ranked: false, games_played: 3 },
    { name: 'New', ranked: false, games_played: 0 },
  ];

  it('numbers the ranked in the order given', () => {
    expect(playerStandings(players).ranked.map((row) => [row.rank, row.entry.name])).toEqual([
      [1, 'Jess'],
      [2, 'Priya'],
      [3, 'Nathan'],
    ]);
  });

  it('groups the rest by games played, the closest to ranking first', () => {
    expect(playerStandings(players).provisional.map((group) => [group.played, group.needed, group.entries.map((p) => p.name)])).toEqual([
      [3, MIN_GAMES_TO_RANK, ['Zed']],
      [2, MIN_GAMES_TO_RANK, ['Kai', 'Mo']],
      [0, MIN_GAMES_TO_RANK, ['New']],
    ]);
  });

  it('never shows more games than it takes', () => {
    // All time has no ranking threshold: a player the API calls unranked may have played plenty
    const [group] = playerStandings([{ ranked: false, games_played: 9 }]).provisional;
    expect(group.played).toBe(MIN_GAMES_TO_RANK);
  });

  it('takes nothing', () => {
    expect(playerStandings(null)).toEqual({ ranked: [], provisional: [] });
  });
});

describe('deckStandings', () => {
  it('places ranked decks and keeps the unranked after them', () => {
    const decks = [
      { name: 'Counters Matter', ranked: true },
      { name: 'New Brew', ranked: false },
      { name: 'Cascade Chaos', ranked: true },
    ];
    expect(deckStandings(decks).map((row) => [row.place, row.entry.name])).toEqual([
      [1, 'Counters Matter'],
      [2, 'Cascade Chaos'],
      [null, 'New Brew'],
    ]);
    expect(deckStandings(undefined)).toEqual([]);
  });
});

describe('eloSeries', () => {
  it('is the Elo after each game, oldest first', () => {
    expect(eloSeries([{ elo: 1016 }, { elo: 1010 }, { elo: 1024 }])).toEqual([1016, 1010, 1024]);
    expect(eloSeries(null)).toEqual([]);
  });
});

describe('bestDeck', () => {
  const deck = (name: string, games_played: number, wins: number, extra: object = {}) => ({
    name,
    games_played,
    wins,
    win_rate: games_played ? (wins / games_played) * 100 : 0,
    commander_image_url: `https://art.test/${name}.jpg`,
    ...extra,
  });

  it('is the best win rate among decks that have played enough to rank', () => {
    const decks = [deck('Death Taxes Twice', 12, 4), deck('Counters Matter', 11, 6), deck('One Hit Wonder', 1, 1)];
    expect(bestDeck(decks)?.name).toBe('Counters Matter');
  });

  it('falls back to the most wins, then the most played', () => {
    expect(bestDeck([deck('A', 2, 1), deck('B', 3, 2)])?.name).toBe('B');
    expect(bestDeck([deck('A', 2, 0), deck('B', 3, 0)])?.name).toBe('B');
  });

  it('prefers a deck with art, and one that is not disabled', () => {
    expect(bestDeck([deck('No Art', 20, 15, { commander_image_url: null }), deck('Art', 5, 1)])?.name).toBe('Art');
    expect(bestDeck([deck('Retired', 20, 15, { disabled: true }), deck('Active', 5, 1)])?.name).toBe('Active');
  });

  it('is null with no decks', () => {
    expect(bestDeck([])).toBeNull();
    expect(bestDeck(null)).toBeNull();
  });
});

describe('suggestDeckName', () => {
  it("starts a deck's name from its commander", () => {
    expect(suggestDeckName('Narset, Enlightened Master')).toBe('Narset, Enlightened Master');
    expect(suggestDeckName('Esika, God of the Tree // The Prismatic Bridge')).toBe('Esika, God of the Tree');
    expect(suggestDeckName(null)).toBe('');
  });
});

const GAMES: ProfileGameMatch[] = [
  {
    id: 'm3',
    match_date: '2026-12-03',
    winner_player_id: 'jess',
    players: [
      { player_id: 'jess', player_name: 'Jess', deck_name: 'Death Taxes Twice', is_winner: true, elimination_order: 1, elo_change: 15 },
      {
        player_id: 'nathan',
        player_name: 'Nathan',
        deck_name: 'Ninja Tax',
        deck_colors: ['U', 'B'],
        commander_image_url: 'https://art.test/yuriko.jpg',
        is_winner: false,
        elimination_order: 2,
        elo_change: -8.4,
      },
      { player_id: 'owen', player_name: 'Owen', deck_name: 'Goblin Bomb', is_winner: false, elimination_order: 3 },
    ],
  },
  {
    id: 'm2',
    match_date: '2026-12-02T00:00:00',
    winner_player_id: 'owen',
    players: [
      { player_id: 'owen', player_name: 'Owen', is_winner: true },
      { player_id: 'jess', player_name: 'Jess', is_winner: false },
      { player_id: 'theo', player_name: 'Theo', is_winner: false },
    ],
  },
  {
    id: 'm1',
    match_date: '2026-12-01',
    winner_player_id: 'nathan',
    players: [
      { player_id: 'nathan', player_name: 'Nathan', deck_name: 'Extra Turns, Sorry', is_winner: true },
      { player_id: 'jess', player_name: 'Jess', is_winner: false },
    ],
  },
];

describe('playerGames', () => {
  it('keeps the games the player sat in, in the order given', () => {
    expect(playerGames(GAMES, 'nathan').map((game) => game.id)).toEqual(['m3', 'm1']);
  });

  it('says how each went', () => {
    const [lost, won] = playerGames(GAMES, 'nathan');
    expect(lost).toMatchObject({
      date: '2026-12-03',
      deckName: 'Ninja Tax',
      art: 'https://art.test/yuriko.jpg',
      colors: ['U', 'B'],
      won: false,
      place: 2,
      players: 3,
      winnerName: 'Jess',
      result: 'Jess won',
      eloChange: -8.4,
    });
    expect(won).toMatchObject({ deckName: 'Extra Turns, Sorry', art: null, won: true, place: 1, result: 'Won', eloChange: null });
  });

  it('is empty for a guest', () => {
    expect(playerGames(GAMES, null)).toEqual([]);
    expect(playerGames(null, 'nathan')).toEqual([]);
  });
});

describe('shortDate', () => {
  it('is the month and day, with the year when it is another one', () => {
    expect(shortDate('2026-12-03')).toBe('Dec 3');
    expect(shortDate('2026-12-03', '2026-12-06')).toBe('Dec 3');
    expect(shortDate('2025-11-20', '2026-12-06')).toBe('Nov 20, 2025');
    expect(shortDate('not a date')).toBe('');
    expect(shortDate(null)).toBe('');
  });
});

describe('seasonProgress', () => {
  it('is the share of the season behind today', () => {
    // Season 1 on 6 December 2026: 92 days, 26 left
    expect(seasonProgress({ start: '2026-10-01', end: '2026-12-31', days_remaining: 26 })).toBeCloseTo(66 / 92, 5);
  });

  it('is full for a finished season and empty for one about to start', () => {
    expect(seasonProgress({ start: '2026-07-01', end: '2026-09-30', days_remaining: 0 })).toBe(1);
    expect(seasonProgress({ start: '2027-01-01', end: '2027-03-31', days_remaining: 90 })).toBe(0);
  });

  it('stays between 0 and 1 whatever it is given', () => {
    expect(seasonProgress({ start: '2026-10-01', end: '2026-12-31', days_remaining: 500 })).toBe(0);
    expect(seasonProgress({ start: '2026-10-01', end: '2026-12-31', days_remaining: -3 })).toBe(1);
    expect(seasonProgress({ start: '', end: '', days_remaining: 3 })).toBe(0);
    expect(seasonProgress(null)).toBe(0);
  });
});

describe('monthLabel', () => {
  it('names the month a season ended', () => {
    expect(monthLabel('2026-09-30')).toBe('Sep 2026');
    expect(monthLabel('2026-12-31')).toBe('Dec 2026');
    expect(monthLabel('')).toBe('');
    expect(monthLabel('2026-13-01')).toBe('');
  });
});

/** `GET /seasons/hall-of-fame/` awards for the demo pod's Founder's Season */
const HALL: ChampionAward[] = [
  {
    award_type: 'deck_placement',
    placement: 2,
    player_id: 'theo',
    player_name: 'Theo',
    deck_name: 'Hasty Fatties',
    commander_image_url: 'https://art.test/xenagos.jpg',
    colors: ['R', 'G'],
  },
  {
    award_type: 'deck_placement',
    placement: 1,
    player_id: 'nathan',
    player_name: 'Nathan',
    deck_name: 'The Returned King',
    commander_image_url: 'https://art.test/kenrith.jpg',
    colors: ['W', 'U', 'B', 'R', 'G'],
  },
  { award_type: 'peak_elo', placement: 1, player_id: 'nathan', player_name: 'Nathan', stats: { wins: 2, games_played: 4 } },
  { award_type: 'player_placement', placement: 2, player_id: 'theo', player_name: 'Theo', stats: { wins: 1, losses: 3 } },
  { award_type: 'player_placement', placement: 1, player_id: 'nathan', player_name: 'Nathan', stats: { wins: 2, losses: 2 } },
];

describe('seasonChampion', () => {
  it('is whoever placed first, with their own placed deck', () => {
    expect(seasonChampion(HALL)).toEqual({
      playerId: 'nathan',
      name: 'Nathan',
      picture: null,
      customAvatar: null,
      wins: 2,
      losses: 2,
      art: 'https://art.test/kenrith.jpg',
      colors: ['W', 'U', 'B', 'R', 'G'],
      deckName: 'The Returned King',
    });
  });

  it("takes the season's top deck when the champion has none placed", () => {
    const awards = HALL.map((award) =>
      award.award_type === 'player_placement' ? { ...award, placement: award.placement === 1 ? 2 : 1 } : award,
    );
    const champion = seasonChampion(awards.filter((award) => !(award.award_type === 'deck_placement' && award.player_id === 'theo')));
    expect(champion).toMatchObject({ name: 'Theo', deckName: 'The Returned King', wins: 1, losses: 3 });
  });

  it('works losses out from games when the award has none', () => {
    expect(
      seasonChampion([{ award_type: 'player_placement', placement: 1, player_id: 'p', player_name: 'P', stats: { wins: 3, games_played: 5 } }]),
    ).toMatchObject({ wins: 3, losses: 2, art: null, colors: [] });
  });

  it('is null when nobody ranked', () => {
    expect(seasonChampion(HALL.filter((award) => award.award_type !== 'player_placement'))).toBeNull();
    expect(seasonChampion(null)).toBeNull();
  });
});

describe('recapShareText', () => {
  it('says the place, the season, the pod, the record and the Elo', () => {
    expect(
      recapShareText({ season: { label: "Founder's Season" }, pod_name: 'Thursday Night Magic', rank: 1, games_played: 4, wins: 2, losses: 2, elo: 1018 }),
    ).toBe("1st in Founder's Season · Thursday Night Magic · 2–2 · 1018 Elo");
  });

  it('leaves out what there is none of', () => {
    expect(recapShareText({ season: { label: 'Season 1' }, rank: null, games_played: 0, wins: 0, losses: 0, elo: null })).toBe('Season 1');
    expect(recapShareText({ season: { label: 'Season 1' }, rank: null, games_played: 2, wins: 1, losses: 1 })).toBe('Season 1 · 1–1');
  });
});

describe('badge sheet', () => {
  const badges = buildBadges(
    [
      {
        id: 'a-second',
        pod_id: 'pod1',
        pod_name: 'Thursday Night Magic',
        season: 1,
        award_type: 'player_placement',
        placement: 2,
        stats: { games_played: 23, wins: 14, losses: 9, win_rate: 60.9, elo: 1021 },
      },
      {
        id: 'a-deck',
        pod_id: 'pod1',
        pod_name: 'Thursday Night Magic',
        season: 0,
        award_type: 'deck_placement',
        placement: 1,
        deck_id: 'd1',
        deck_name: 'The Returned King',
        stats: { games_played: 4, wins: 2, losses: 2, win_rate: 50 },
      },
    ],
    [{ event_id: 'ev1', event_name: 'Fall Brawl', event_type: 'tournament', event_date: '2026-11-16', placement: 1, total_points: 11 }],
  );
  const season = badges.find((badge) => badge.kind === 'season')!;
  const deck = badges.find((badge) => badge.kind === 'deck')!;
  const event = badges.find((badge) => badge.kind === 'event')!;

  const standings = [
    { player_id: 'nathan', wins: 2, round_points: [4, 3, 4] },
    { player_id: 'jess', wins: 1, round_points: [3, 4, 2] },
  ];

  it("keeps a season badge's own figures", () => {
    expect(badgeSheetFigures(season, standings, 'nathan')).toBe(season.figures);
    expect(badgeSheetFigures(season).map((figure) => figure.label)).toEqual(['Record', 'Win rate', 'Elo at the end']);
  });

  it("gives an event badge its record from the event's standings, ahead of its points", () => {
    expect(badgeSheetFigures(event, standings, 'nathan')).toEqual([
      { key: 'record', label: 'Record', value: '2–1' },
      { key: 'winRate', label: 'Win rate', value: '67%' },
      { key: 'points', label: 'Points', value: '11' },
    ]);
  });

  it('shows the points alone until the standings are in, or when the player is not in them', () => {
    expect(badgeSheetFigures(event)).toBe(event.figures);
    expect(badgeSheetFigures(event, standings, 'kai')).toBe(event.figures);
    expect(badgeSheetFigures(event, [{ player_id: 'nathan', wins: 0, round_points: [] }], 'nathan')).toBe(event.figures);
  });

  it("leads a season badge to that season's standings, and a deck badge to its decks", () => {
    expect(badgeDestination(season)).toEqual({ kind: 'season', season: 1, podId: 'pod1', decks: false, label: 'Season 1 standings' });
    expect(badgeDestination(deck)).toEqual({ kind: 'season', season: 0, podId: 'pod1', decks: true, label: "Founder's Season standings" });
  });

  it('leads an event badge to its event', () => {
    expect(badgeDestination(event)).toEqual({ kind: 'event', eventId: 'ev1', label: 'Fall Brawl' });
  });
});

describe('createRequestCache', () => {
  it('asks once for each key and shares the answer', async () => {
    const load = vi.fn(async (key: string) => `bracket of ${key}`);
    const cache = createRequestCache(load);
    expect(cache.peek('a')).toBeUndefined();
    const [first, second] = await Promise.all([cache.get('a'), cache.get('a')]);
    expect(first).toBe('bracket of a');
    expect(second).toBe('bracket of a');
    expect(await cache.get('b')).toBe('bracket of b');
    expect(load).toHaveBeenCalledTimes(2);
    expect(cache.peek('a')).toBe('bracket of a');
  });

  it('forgets a failure, so the next ask tries again', async () => {
    let online = false;
    const load = vi.fn(async () => {
      if (!online) throw new Error('offline');
      return 4;
    });
    const cache = createRequestCache(load);
    await expect(cache.get('deck')).rejects.toThrow('offline');
    expect(cache.peek('deck')).toBeUndefined();
    online = true;
    expect(await cache.get('deck')).toBe(4);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('loads again after a key is forgotten or the cache is cleared', async () => {
    let n = 0;
    const cache = createRequestCache(async () => (n += 1));
    expect(await cache.get('k')).toBe(1);
    cache.delete('k');
    expect(cache.peek('k')).toBeUndefined();
    expect(await cache.get('k')).toBe(2);
    cache.clear();
    expect(await cache.get('k')).toBe(3);
  });

  it('does not let a forgotten request fill the cache when it lands late', async () => {
    let release: (value: number) => void = () => {};
    const cache = createRequestCache(() => new Promise<number>((resolve) => (release = resolve)));
    const stale = cache.get('k');
    cache.delete('k');
    release(1);
    await stale;
    expect(cache.peek('k')).toBeUndefined();
  });
});

describe('profileFavorites', () => {
  it('names the favourite colour and identity, in W U B R G order', () => {
    expect(profileFavorites({ color: 'R', identity: ['U', 'R'] })).toEqual([
      { key: 'color', label: 'Favorite color', colors: ['R'], name: 'Red' },
      { key: 'identity', label: 'Favorite identity', colors: ['U', 'R'], name: 'Izzet' },
    ]);
    expect(profileFavorites({ color: 'G', identity: ['G'] })[1].name).toBe('Mono-Green');
    expect(profileFavorites({ color: 'W', identity: ['G', 'R', 'B', 'U', 'W'] })[1].colors).toEqual(['W', 'U', 'B', 'R', 'G']);
  });

  it('leaves out what a player without decks does not have', () => {
    expect(profileFavorites({ color: null, identity: null })).toEqual([]);
    expect(profileFavorites({ color: null, identity: [] })).toEqual([]);
    expect(profileFavorites({})).toEqual([]);
  });
});
