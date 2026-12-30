import { describe, expect, it } from 'vitest';
import {
  clockBlockLabel,
  finishedForHome,
  gameClock,
  hasKnockouts,
  namesLabel,
  nightAwards,
  nightCardLine,
  nightClock,
  nightDecks,
  nightFigures,
  nightGameLines,
  nightKicker,
  nightMvp,
  nightPlayers,
  nightStrip,
  nightTurnout,
  playedGames,
  showsStory,
  type StoryNightDetail,
  type StoryNightGame,
} from '../src/areas/nightStory';

const local = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min);
/** As the API writes a game's times: UTC without a zone marker. */
const naive = (date: Date) => date.toISOString().slice(0, -1);

const NIGHT_START = local(2026, 12, 4, 19);
const at = (minutes: number) => new Date(NIGHT_START.getTime() + minutes * 60000);

const seat = (name: string, deck: string, extra: Partial<StoryNightGame['players'][number]> = {}) => ({
  player_id: name.toLowerCase(),
  player_name: name,
  deck_id: deck.toLowerCase().replace(/ /g, '-'),
  deck_name: deck,
  commander_image_url: `https://art.example/${deck.toLowerCase().replace(/ /g, '-')}.jpg`,
  ...extra,
});

/** Milo's night: start (minutes after 7pm), length, winner, deck. */
const MILO: [number, number, string, string][] = [
  [5, 52, 'Owen', 'Goblin Bomb'],
  [62, 86, 'Jess', 'Death Taxes Twice'],
  [154, 38, 'Nathan', 'Ninja Tax'],
  [195, 41, 'Jess', 'Death Taxes Twice'],
  [240, 44, 'Priya', 'Cascade Chaos'],
];

function game([start, minutes, winner, deck]: (typeof MILO)[number], i: number, extra: Partial<StoryNightGame> = {}): StoryNightGame {
  const loser = winner === 'Theo' ? 'Kai' : 'Theo';
  return {
    id: `g${i + 1}`,
    winner_player_id: winner.toLowerCase(),
    players: [
      seat(winner, deck, { is_winner: true }),
      seat(loser, 'Hasty Fatties', { elimination_type: 'kill', eliminated_by_player_id: winner.toLowerCase() }),
    ],
    duration_seconds: minutes * 60,
    first_player_position: i === 2 ? 0 : 1,
    started_at: naive(at(start)),
    created_at: naive(at(start + minutes)),
    ...extra,
  };
}

function night(games: StoryNightGame[], overrides: Partial<StoryNightDetail> = {}): StoryNightDetail {
  return {
    title: "Commander at Jess's",
    starts_at: NIGHT_START.toISOString(),
    location: "Jess's place",
    status: 'wrapped',
    game_count: games.length,
    winners: [],
    mvp: { player_id: 'jess', player_name: 'Jess' },
    // The API lists games latest first
    games: [...games].reverse(),
    wrapup: {
      table_seconds: games.reduce((s, g) => s + (g.duration_seconds ?? 0), 0),
      players: [
        { player_id: 'jess', player_name: 'Jess', avatar: 'https://pic.example/jess.png', games: 5, wins: 2, knockouts: 4, elo_change: 22.4 },
        { player_id: 'owen', player_name: 'Owen', games: 5, wins: 1, knockouts: 5, elo_change: 6 },
        { player_id: 'theo', player_name: 'Theo', games: 3, wins: 0, knockouts: 1, elo_change: null },
      ],
      decks: [
        { deck_id: 'dtt', deck_name: 'Death Taxes Twice', player_id: 'jess', player_name: 'Jess', colors: ['W', 'B'], games: 3, wins: 2, commander: 'Teysa Karlov', commander_image_url: 'https://art.example/teysa.jpg' },
        { deck_id: 'hf', deck_name: 'Hasty Fatties', player_id: 'theo', player_name: 'Theo', colors: ['R', 'G'], games: 3, wins: 0 },
      ],
      turnout: { going: 6, played: 5, no_shows: ['Kai'], walk_ins: ['Theo'] },
    },
    ...overrides,
  };
}

const MILO_NIGHT = night(MILO.map((g, i) => game(g, i)));

describe('the night page', () => {
  it('tells the story once the night is over and has games', () => {
    expect(showsStory({ status: 'wrapped', game_count: 5 })).toBe(true);
    expect(showsStory({ status: 'over', game_count: 1 })).toBe(true);
    expect(showsStory({ status: 'over', game_count: 0 })).toBe(false);
    expect(showsStory({ status: 'live', game_count: 3 })).toBe(false);
    expect(showsStory({ status: 'cancelled', game_count: 3 })).toBe(false);
  });

  it('heads it with the day and the place', () => {
    expect(nightKicker(MILO_NIGHT, local(2026, 12, 9))).toBe("Friday, Dec 4 · Jess's place");
    expect(nightKicker({ ...MILO_NIGHT, location: null }, local(2027, 2, 1))).toBe('Friday, Dec 4, 2026');
  });

  it('draws the strip from the winners, missing art included', () => {
    const winners = [
      { match_id: 'a', player_id: 'owen', player_name: 'Owen', deck_name: 'Goblin Bomb', commander_image_url: 'x.jpg' },
      { match_id: 'b', player_id: 'jess', player_name: 'Jess', deck_name: 'Death Taxes Twice', commander_image_url: null },
    ];
    expect(nightStrip({ winners })).toEqual(['x.jpg', null]);
  });

  it('counts games, time at the table and players', () => {
    expect(nightFigures(MILO_NIGHT)).toEqual([
      { key: 'games', value: '5', label: 'Games' },
      { key: 'table', value: '4h 21m', label: 'At the table' },
      { key: 'players', value: '3', label: 'Players' },
    ]);
    // Old games carry no length: no time at the table
    const untimed = night(MILO.map((g, i) => game(g, i, { duration_seconds: null })));
    expect(nightFigures(untimed).map(f => f.label)).toEqual(['Games', 'Players']);
  });
});

describe('the games in play order', () => {
  it('puts them in the order they started, not saved', () => {
    // The second game started first but was saved last
    const games = [game(MILO[1], 0), game(MILO[0], 1)];
    expect(playedGames(games).map(g => g.id)).toEqual(['g2', 'g1']);
  });

  it('starts a game saved without a start its length before it was saved', () => {
    const [g] = playedGames([game(MILO[0], 0, { started_at: null })]);
    expect(g.start?.getTime()).toBe(at(5).getTime());
  });

  it('lists each with its winner, deck, start and length', () => {
    expect(nightGameLines(MILO_NIGHT.games)).toEqual([
      { id: 'g1', art: 'https://art.example/goblin-bomb.jpg', winner: 'Owen', deck: 'Goblin Bomb', time: '7:05', length: '52m' },
      { id: 'g2', art: 'https://art.example/death-taxes-twice.jpg', winner: 'Jess', deck: 'Death Taxes Twice', time: '8:02', length: '1h 26m' },
      { id: 'g3', art: 'https://art.example/ninja-tax.jpg', winner: 'Nathan', deck: 'Ninja Tax', time: '9:34', length: '38m' },
      { id: 'g4', art: 'https://art.example/death-taxes-twice.jpg', winner: 'Jess', deck: 'Death Taxes Twice', time: '10:15', length: '41m' },
      { id: 'g5', art: 'https://art.example/cascade-chaos.jpg', winner: 'Priya', deck: 'Cascade Chaos', time: '11:00', length: '44m' },
    ]);
    expect(gameClock(local(2026, 12, 5, 0, 7))).toBe('12:07');
  });

  it('keeps a game with no length, without one', () => {
    const [line] = nightGameLines([game(MILO[0], 0, { duration_seconds: null, started_at: null })]);
    expect(line.length).toBeNull();
    expect(line.time).toBe('7:57');
  });
});

describe('the night on the clock', () => {
  const clock = nightClock(MILO_NIGHT.games)!;

  it('runs from the hour before the first game to the hour after the last', () => {
    expect(clock.ticks.map(t => t.label)).toEqual(['7pm', '8', '9', '10', '11', '12']);
    expect(clock.ticks.map(t => t.at)).toEqual([0, 0.2, 0.4, 0.6, 0.8, 1]);
  });

  it('draws each game as long as it ran and picks out the longest', () => {
    const [first, second] = clock.blocks;
    expect(first.left).toBeCloseTo(5 / 300);
    expect(first.width).toBeCloseTo(52 / 300);
    expect(clock.blocks.filter(b => b.longest).map(b => b.id)).toEqual(['g2']);
    expect(second.winner).toBe('Jess');
    expect(clock.lanes).toBe(1);
    expect(clock.blocks.every(b => b.lane === 0)).toBe(true);
  });

  it('gives games at two tables at once rows of their own', () => {
    const twoTables = nightClock([game([0, 60, 'Owen', 'Goblin Bomb'], 0), game([10, 50, 'Jess', 'Death Taxes Twice'], 1), game([65, 30, 'Priya', 'Cascade Chaos'], 2)])!;
    expect(twoTables.blocks.map(b => b.lane)).toEqual([0, 1, 0]);
    expect(twoTables.lanes).toBe(2);
  });

  it('spaces the hours out on a long night, and handles one game', () => {
    const long = nightClock([game([0, 60, 'Owen', 'Goblin Bomb'], 0), game([470, 60, 'Jess', 'Death Taxes Twice'], 1)])!;
    expect(long.ticks.map(t => t.label)).toEqual(['7pm', '9', '11', '1', '3']);
    const one = nightClock([game([5, 52, 'Owen', 'Goblin Bomb'], 0)])!;
    expect(one.ticks.map(t => t.label)).toEqual(['7pm', '8']);
    expect(one.blocks[0].longest).toBe(false);
  });

  it('draws a game with no length at the smallest size, and nothing when no game has a time', () => {
    const clockOf = nightClock([game(MILO[0], 0, { duration_seconds: null, started_at: null })])!;
    expect(clockOf.blocks[0].width).toBe(0);
    expect(nightClock([{ ...game(MILO[0], 0), started_at: null, created_at: null }])).toBeNull();
  });

  it('labels a block with the name, the initial or nothing, by its width', () => {
    expect(clockBlockLabel('Owen', 60)).toBe('Owen');
    expect(clockBlockLabel('Nathan', 40)).toBe('N');
    expect(clockBlockLabel('Nathan', 14)).toBe('');
  });
});

describe('awards', () => {
  it("names the MVP with their night", () => {
    expect(nightMvp(MILO_NIGHT)).toEqual({ playerId: 'jess', name: 'Jess', avatar: 'https://pic.example/jess.png', detail: '2 of 5 won · 4 knockouts' });
  });

  it('gives most knockouts, fastest win, longest game and wins going first', () => {
    expect(nightAwards(MILO_NIGHT)).toEqual([
      { key: 'knockouts', label: 'Most knockouts', value: '5', detail: 'Owen' },
      { key: 'fastest', label: 'Fastest win', value: '38m', detail: 'Nathan · Ninja Tax' },
      { key: 'longest', label: 'Longest game', value: '1h 26m', detail: 'Jess won it' },
      { key: 'first', label: 'Went first', value: '1 of 5', detail: 'won going first' },
    ]);
  });

  it('shares an award between everyone tied for it', () => {
    const tied = night(MILO_NIGHT.games, {
      wrapup: { ...MILO_NIGHT.wrapup!, players: MILO_NIGHT.wrapup!.players.map(p => ({ ...p, knockouts: p.player_id === 'theo' ? 1 : 4 })) },
    });
    expect(nightAwards(tied)[0]).toMatchObject({ value: '4', detail: 'Jess and Owen' });
    expect(namesLabel(['Owen', 'Jess', 'Priya'])).toBe('Owen, Jess and Priya');
    // The same length twice: the earlier game
    const same = night([game([5, 40, 'Owen', 'Goblin Bomb'], 0), game([60, 40, 'Jess', 'Death Taxes Twice'], 1)]);
    expect(nightAwards(same).find(a => a.key === 'fastest')?.detail).toBe('Owen · Goblin Bomb');
    expect(nightAwards(same).find(a => a.key === 'longest')?.detail).toBe('Owen won it');
  });

  it('leaves out what old games did not record', () => {
    const old = night(
      MILO.map((g, i) => ({
        ...game(g, i, { duration_seconds: null, first_player_position: null }),
        players: [seat(g[2], g[3], { is_winner: true }), seat('Theo', 'Hasty Fatties')],
      })),
    );
    expect(hasKnockouts(old.games)).toBe(false);
    expect(nightAwards(old)).toEqual([]);
    expect(nightMvp(old)?.detail).toBe('2 of 5 won');
    expect(nightPlayers(old)[0].line).toBe('2 of 5 won');
  });

  it('has no longest game with one timed game, and no MVP without a win', () => {
    const one = night([game(MILO[0], 0)]);
    expect(nightAwards(one).map(a => a.key)).toEqual(['knockouts', 'fastest', 'first']);
    const winless = night([game(MILO[0], 0)], { wrapup: { ...MILO_NIGHT.wrapup!, players: [{ player_id: 'a', player_name: 'A', games: 1, wins: 0, knockouts: 0 }] } });
    expect(nightMvp(winless)).toBeNull();
  });
});

describe('players, decks and turnout', () => {
  it("ranks each player's night with their Elo change", () => {
    expect(nightPlayers(MILO_NIGHT)).toEqual([
      { playerId: 'jess', rank: 1, name: 'Jess', avatar: 'https://pic.example/jess.png', line: '2 of 5 won · 4 knockouts', elo: 22.4 },
      { playerId: 'owen', rank: 2, name: 'Owen', avatar: null, line: '1 of 5 won · 5 knockouts', elo: 6 },
      { playerId: 'theo', rank: 3, name: 'Theo', avatar: null, line: '0 of 3 won · 1 knockout', elo: null },
    ]);
  });

  it('gives each deck its record on the night', () => {
    expect(nightDecks(MILO_NIGHT)).toEqual([
      { deckId: 'dtt', name: 'Death Taxes Twice', commander: 'Teysa Karlov', art: 'https://art.example/teysa.jpg', colors: ['W', 'B'], wins: 2, losses: 1 },
      { deckId: 'hf', name: 'Hasty Fatties', commander: null, art: null, colors: ['R', 'G'], wins: 0, losses: 3 },
    ]);
  });

  it('sets who said they were going against who played', () => {
    expect(nightTurnout(MILO_NIGHT)).toEqual({
      figures: [
        { key: 'going', value: '6', label: 'Said going' },
        { key: 'played', value: '5', label: 'Played' },
      ],
      rows: [
        { key: 'no-shows', title: 'No-shows', names: 'Kai' },
        { key: 'walk-ins', title: 'Walk-ins', names: 'Theo' },
      ],
    });
    const everyone = night(MILO_NIGHT.games, { wrapup: { ...MILO_NIGHT.wrapup!, turnout: { going: 5, played: 5, no_shows: [], walk_ins: [] } } });
    expect(nightTurnout(everyone)?.rows).toEqual([]);
    expect(nightTurnout({ ...MILO_NIGHT, wrapup: null })).toBeNull();
  });
});

describe('the card in Events', () => {
  it('names the winner and the games', () => {
    expect(nightCardLine({ mvp: { player_id: 'jess', player_name: 'Jess' }, game_count: 5 })).toEqual({ winner: 'Jess', line: 'Jess · 5 games' });
    expect(nightCardLine({ mvp: null, game_count: 1 })).toEqual({ winner: null, line: '1 game' });
  });
});

describe('the finished night at home', () => {
  const card = (id: string, start: Date, status: StoryNightDetail['status'] = 'wrapped', game_count = 6) => ({
    id, status, game_count, starts_at: start.toISOString(),
  });
  const last = card('last', local(2026, 12, 29, 17, 30));

  it('stays through the day after, then goes', () => {
    expect(finishedForHome([last], local(2026, 12, 29, 22, 30))?.id).toBe('last');
    expect(finishedForHome([last], local(2026, 12, 30, 23, 59))?.id).toBe('last');
    expect(finishedForHome([last], local(2026, 12, 31, 0, 0))).toBeNull();
  });

  it('crosses a month and a year', () => {
    const eve = card('eve', local(2026, 12, 31, 19));
    expect(finishedForHome([eve], local(2027, 1, 1, 20))?.id).toBe('eve');
    expect(finishedForHome([eve], local(2027, 1, 2, 0, 1))).toBeNull();
  });

  it('is the latest one with games, never one ahead, on now or cancelled', () => {
    const now = local(2026, 12, 30, 12);
    const day = local(2026, 12, 30, 9);
    expect(finishedForHome([last, card('day', day)], now)?.id).toBe('day');
    expect(finishedForHome([last, card('empty', day, 'wrapped', 0), card('off', day, 'cancelled')], now)?.id).toBe('last');
    expect(finishedForHome([card('on', day, 'live'), card('next', local(2027, 1, 5, 18), 'upcoming', 0)], now)).toBeNull();
    expect(finishedForHome([card('over', day, 'over')], now)?.id).toBe('over');
  });
});
