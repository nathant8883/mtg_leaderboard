import { describe, expect, it } from 'vitest';
import {
  BRACKET_REASONS,
  CURVE_KEYS,
  STATS_MATRIX_MIN_GAMES,
  bracketLabel,
  bracketName,
  bracketReasonRows,
  bracketScale,
  bracketSources,
  bracketTag,
  cardFinder,
  cardImageUrl,
  cardPageUrl,
  cardTypeCounts,
  deckBracket,
  deckFigures,
  deckGames,
  listedCards,
  manaCurve,
  playedCards,
  statsCalendar,
  statsCalendarLevel,
  statsColoursPlayed,
  statsColourCountWinRates,
  statsColourWinRates,
  statsFirstSeat,
  statsTopIdentities,
  statsDay,
  statsEloChart,
  statsFinishSplit,
  statsHeadToHeads,
  statsInsightIcon,
  statsKnockoutTargets,
  statsKnockouts,
  statsLastGame,
  statsMatrix,
  statsMatrixTint,
  statsMonth,
  statsPodFigures,
  statsTableSizes,
  statsTierRows,
  statsMatrixNames,
  statsRivalHighlights,
  statsVarietyWord,
  versionSummary,
  type DeckBracket,
  type DeckStats,
  type DecklistCard,
} from '../src';

function card(name: string, extra: Partial<DecklistCard> = {}): DecklistCard {
  return { name, name_key: name.toLowerCase(), quantity: 1, board: 'mainboard', foil: false, color_identity: [], ...extra };
}

function bracket(extra: Partial<DeckBracket> = {}): DeckBracket {
  return {
    bracket: 4,
    reasons: ['game_changers', 'extra_turns'],
    game_changers: ['Rhystic Study', 'Cyclonic Rift'],
    extra_turns: ['Time Warp'],
    mass_land_denial: [],
    tutors: [],
    combos: [],
    counts: { game_changers: 2, extra_turns: 1, mass_land_denial: 0, tutors: 0, combos: 0 },
    cards_hidden: false,
    spellbook: true,
    source: 'moxfield',
    source_bracket: 4,
    source_auto_bracket: 4,
    ...extra,
  };
}

describe('days and months', () => {
  it('writes a day as month and date', () => {
    expect(statsDay('2026-12-04')).toBe('Dec 4');
    expect(statsDay('2026-10-01T19:30:00')).toBe('Oct 1');
  });

  it('gives nothing for what is not a date', () => {
    expect(statsDay('')).toBe('');
    expect(statsDay(null)).toBe('');
    expect(statsDay('2026-13-04')).toBe('');
  });

  it('writes a month with its year', () => {
    expect(statsMonth('2026-11')).toBe('Nov 2026');
    expect(statsMonth(null)).toBe('');
  });
});

describe('bracket names', () => {
  it('names the five brackets', () => {
    expect([1, 2, 3, 4, 5].map(bracketName)).toEqual(['Exhibition', 'Battlecruiser', 'Clash', 'High-Power', 'Unlimited']);
  });

  it('tags a tile', () => {
    expect(bracketTag(3)).toBe('B3');
    expect(bracketLabel(4)).toBe('Bracket 4, High-Power');
  });

  it('says nothing for what is not a bracket', () => {
    for (const value of [0, 6, null, undefined, 2.5]) {
      expect(bracketName(value)).toBe('');
      expect(bracketTag(value)).toBe('');
      expect(bracketLabel(value)).toBe('');
    }
  });

  it('lays the scale out around the deck', () => {
    expect(bracketScale(4).map((step) => step.step)).toEqual(['below', 'below', 'below', 'on', 'above']);
    expect(bracketScale(1).map((step) => step.step)).toEqual(['on', 'above', 'above', 'above', 'above']);
    expect(bracketScale(null).map((step) => step.step)).toEqual(['above', 'above', 'above', 'above', 'above']);
  });
});

describe('bracketReasonRows', () => {
  it('keeps the reasons that found something, in the listed order', () => {
    const rows = bracketReasonRows(bracket());
    expect(rows.map((row) => row.key)).toEqual(['game_changers', 'extra_turns']);
    expect(rows[0]).toMatchObject({ title: 'Game Changers', count: 2, counted: true, groups: [['Rhystic Study', 'Cyclonic Rift']] });
    expect(rows[1]).toMatchObject({ title: 'Extra turns', count: 1, groups: [['Time Warp']] });
  });

  it('gives each combo its own group', () => {
    const rows = bracketReasonRows(
      bracket({
        combos: [
          { cards: ['Thassa\'s Oracle', 'Demonic Consultation'], two_card: true, results: ['Win the game'] },
          { cards: ['Isochron Scepter', 'Dramatic Reversal'], two_card: true, results: ['Infinite mana'] },
        ],
        counts: { game_changers: 2, extra_turns: 1, mass_land_denial: 0, tutors: 0, combos: 2 },
      }),
    );
    const combos = rows.find((row) => row.key === 'combos');
    expect(combos?.count).toBe(2);
    expect(combos?.groups).toEqual([
      ['Thassa\'s Oracle', 'Demonic Consultation'],
      ['Isochron Scepter', 'Dramatic Reversal'],
    ]);
    expect(combos?.counted).toBe(false);
  });

  it('knows the combos were counted from the estimate\'s own name for them', () => {
    const rows = bracketReasonRows(
      bracket({
        reasons: ['two_card_combos'],
        combos: [{ cards: ['Thassa\'s Oracle', 'Demonic Consultation'], two_card: true, results: [] }],
        counts: { game_changers: 2, extra_turns: 1, mass_land_denial: 0, tutors: 0, combos: 1 },
      }),
    );
    expect(rows.map((row) => [row.key, row.counted])).toEqual([
      ['game_changers', false],
      ['combos', true],
      ['extra_turns', false],
    ]);
  });

  it('keeps the counts of a hidden list, without its cards', () => {
    const rows = bracketReasonRows(bracket({ cards_hidden: true, game_changers: [], extra_turns: [] }));
    expect(rows.map((row) => [row.key, row.count, row.groups])).toEqual([
      ['game_changers', 2, []],
      ['extra_turns', 1, []],
    ]);
  });

  it('has a title for everything the estimate counts', () => {
    expect(BRACKET_REASONS.map((reason) => reason.key).sort()).toEqual(['combos', 'extra_turns', 'fast_mana_game_changers', 'game_changers', 'mass_land_denial', 'tutors']);
    expect(bracketReasonRows(null)).toEqual([]);
  });
});

describe('bracketSources', () => {
  it('shows the bracket set on the source', () => {
    expect(bracketSources(bracket(), 'Moxfield')).toEqual([{ key: 'set', label: 'Moxfield', bracket: 4 }]);
  });

  it('adds the source\'s own estimate when it differs', () => {
    expect(bracketSources(bracket({ source_auto_bracket: 3 }), 'Moxfield')).toEqual([
      { key: 'set', label: 'Moxfield', bracket: 4 },
      { key: 'auto', label: 'Moxfield auto', bracket: 3 },
    ]);
  });

  it('shows nothing a source did not give', () => {
    expect(bracketSources(bracket({ source_bracket: null, source_auto_bracket: null }), 'ManaBox')).toEqual([]);
  });
});

describe('cards', () => {
  const narset = 'f210adb7-b389-4672-a3eb-0ced9bfe190c';

  it('builds a printing\'s picture address', () => {
    expect(cardImageUrl({ scryfall_id: narset })).toBe(`https://cards.scryfall.io/normal/front/f/2/${narset}.jpg`);
    expect(cardImageUrl({ scryfall_id: narset.toUpperCase() }, 'small')).toBe(`https://cards.scryfall.io/small/front/f/2/${narset}.jpg`);
  });

  it('has no picture without a printing', () => {
    expect(cardImageUrl({ scryfall_id: null })).toBeNull();
    expect(cardImageUrl({ scryfall_id: 'not-an-id' })).toBeNull();
    expect(cardImageUrl(null)).toBeNull();
  });

  it('links a printing to its page', () => {
    expect(cardPageUrl({ set_code: 'cmm', collector_number: '347' })).toBe('https://scryfall.com/card/cmm/347');
    expect(cardPageUrl({ set_code: 'plst', collector_number: 'KTK-190★' })).toBe('https://scryfall.com/card/plst/KTK-190%E2%98%85');
    expect(cardPageUrl({ set_code: 'cmm', collector_number: null })).toBeNull();
  });

  it('lists every board but the maybe board and the side board', () => {
    const cards = [
      card('Narset, Enlightened Master', { board: 'commander' }),
      card('Time Warp'),
      card('Lutri, the Spellchaser', { board: 'companion' }),
      card('Force of Will', { board: 'sideboard' }),
      card('Mana Drain', { board: 'maybeboard' }),
    ];
    expect(listedCards(cards).map((entry) => entry.name)).toEqual(['Narset, Enlightened Master', 'Time Warp', 'Lutri, the Spellchaser']);
    // The stats rule is stricter: the companion is not played either
    expect(playedCards(cards).map((entry) => entry.name)).toEqual(['Narset, Enlightened Master', 'Time Warp']);
    expect(listedCards(null)).toEqual([]);
  });

  it('finds a card by the name the estimate gives', () => {
    const cards = [
      card('Cyclonic Rift', { board: 'maybeboard', scryfall_id: 'maybe' }),
      card('Cyclonic Rift', { scryfall_id: 'main' }),
      card('Sea Gate Restoration // Sea Gate, Reborn'),
    ];
    const find = cardFinder(cards);
    expect(find('cyclonic rift')?.scryfall_id).toBe('main');
    expect(find('Sea Gate Restoration')?.name).toBe('Sea Gate Restoration // Sea Gate, Reborn');
    expect(find('Sea Gate Restoration // Sea Gate, Reborn')?.name).toBe('Sea Gate Restoration // Sea Gate, Reborn');
    expect(find('Time Warp')).toBeNull();
  });
});

describe('manaCurve', () => {
  const row = (mana_value: number, counts: Partial<Record<(typeof CURVE_KEYS)[number], number>>) => ({
    mana_value,
    W: 0,
    U: 0,
    B: 0,
    R: 0,
    G: 0,
    M: 0,
    C: 0,
    ...counts,
  });
  const stats: Pick<DeckStats, 'curve'> = {
    curve: [row(1, { U: 4, W: 2, C: 1 }), row(2, { U: 6, W: 3, R: 3 }), row(3, { U: 5, R: 2 }), row(7, { R: 1, M: 2 })],
  };

  it('always has eight columns, the last for seven and up', () => {
    const curve = manaCurve(stats);
    expect(curve.columns.map((column) => column.label)).toEqual(['0', '1', '2', '3', '4', '5', '6', '7+']);
    expect(curve.columns.map((column) => column.total)).toEqual([0, 7, 12, 7, 0, 0, 0, 3]);
    expect(curve.max).toBe(12);
  });

  it('stacks the biggest colour at the bottom of every column', () => {
    const curve = manaCurve(stats);
    // Blue 15, red 6, white 5, multicolour 2, colourless 1
    expect(curve.columns[2].segments).toEqual([
      { key: 'U', count: 6 },
      { key: 'R', count: 3 },
      { key: 'W', count: 3 },
    ]);
    expect(curve.columns[7].segments.map((segment) => segment.key)).toEqual(['R', 'M']);
  });

  it('lists the colours used in legend order', () => {
    expect(manaCurve(stats).keys).toEqual(['W', 'U', 'R', 'M', 'C']);
  });

  it('is empty without a curve', () => {
    const curve = manaCurve(null);
    expect(curve.columns).toHaveLength(8);
    expect(curve.keys).toEqual([]);
    expect(curve.max).toBe(0);
  });
});

describe('cardTypeCounts and versionSummary', () => {
  it('keeps the types a deck has, in a fixed order', () => {
    expect(cardTypeCounts({ types: { Land: 36, Instant: 24, Sorcery: 19, Creature: 0 } })).toEqual([
      { key: 'Instant', title: 'Instants', count: 24 },
      { key: 'Sorcery', title: 'Sorceries', count: 19 },
      { key: 'Land', title: 'Lands', count: 36 },
    ]);
    expect(cardTypeCounts(null)).toEqual([]);
  });

  it('adds up what a version changed', () => {
    expect(
      versionSummary({
        number: 2,
        added: [
          { name: 'Island', board: 'mainboard', quantity: 2 },
          { name: 'Time Warp', board: 'mainboard', quantity: 1 },
        ],
        removed: [{ name: 'Cancel', board: 'mainboard', quantity: 1 }],
      }),
    ).toEqual({ added: 3, removed: 1, first: false });
  });

  it('knows the first version from one that changed nothing', () => {
    expect(versionSummary({ number: 1, added: [], removed: [] }).first).toBe(true);
    expect(versionSummary({ number: 3, added: [], removed: [] }).first).toBe(false);
  });
});

describe('deckFigures', () => {
  it('gives win rate, record, the bracket of a deck with a list, and power: four figures', () => {
    expect(deckFigures({ games_played: 17, wins: 6, losses: 11 }, 4, 7.46)).toEqual([
      { key: 'winRate', label: 'Win rate', value: '35%' },
      { key: 'record', label: 'Record', value: '6–11' },
      { key: 'bracket', label: 'Bracket', value: '4', lean: null },
      { key: 'power', label: 'Power', value: '7.5' },
    ]);
  });

  it('shows the bracket Power groups the deck in, never below its rules bracket, and how its power leans', () => {
    const bracketOf = (rules: number | null, power?: number | null) => deckFigures({ games_played: 1, wins: 1 }, rules, power).find((f) => f.key === 'bracket');
    expect(bracketOf(4, 5.1)).toMatchObject({ value: '4', lean: 'under' });
    expect(bracketOf(3, 7.9)).toMatchObject({ value: '4', lean: 'over' });
    expect(bracketOf(3, null)).toMatchObject({ value: '3', lean: null });
    expect(bracketOf(null, 7.9)).toBeUndefined();
    expect(deckBracket(2, 5.4)).toEqual({ bracket: 3, lean: 'over' });
    expect(deckBracket(undefined, 5.4)).toBeNull();
  });

  it('puts games first when a bracket or power leaves room', () => {
    expect(deckFigures({ games_played: 3, wins: 1 }, null, 5).map((figure) => figure.key)).toEqual(['games', 'winRate', 'record', 'power']);
    expect(deckFigures({ games_played: 0, wins: 0, losses: 0 })).toEqual([
      { key: 'games', label: 'Games', value: '0' },
      { key: 'winRate', label: 'Win rate', value: '—' },
      { key: 'record', label: 'Record', value: '0–0' },
    ]);
    expect(deckFigures(null).map((figure) => figure.key)).toEqual(['games', 'winRate', 'record']);
  });

  it('works the losses out when they are not given', () => {
    expect(deckFigures({ games_played: 11, wins: 2 }).find((figure) => figure.key === 'record')!.value).toBe('2–9');
  });
});

describe('deckGames', () => {
  const matches = [
    {
      id: 'm3',
      match_date: '2026-12-03',
      winner_deck_id: 'd-jess',
      players: [
        { player_id: 'jess', player_name: 'Jess', deck_id: 'd-jess', elimination_order: 1, is_winner: true },
        { player_id: 'nathan', player_name: 'Nathan', deck_id: 'd-narset', elimination_order: 2 },
        { player_id: 'owen', player_name: 'Owen', deck_id: 'd-owen', elimination_order: 3 },
      ],
    },
    {
      id: 'm2',
      match_date: '2026-11-26',
      winner_deck_id: 'd-narset',
      players: [
        { player_id: 'priya', player_name: 'Priya', deck_id: 'd-narset', is_winner: true },
        { player_id: 'theo', player_name: 'Theo', deck_id: 'd-theo' },
      ],
    },
    {
      id: 'm1',
      match_date: '2026-11-19',
      winner_deck_id: 'd-theo',
      players: [
        { player_id: 'theo', player_name: 'Theo', deck_id: 'd-theo', is_winner: true },
        { player_id: 'nathan', player_name: 'Nathan', deck_id: 'd-narset' },
      ],
    },
  ];

  it('keeps the games the deck sat in, with how it went', () => {
    expect(deckGames(matches, 'd-narset')).toEqual([
      { id: 'm3', day: 'Dec 3', won: false, place: 2, result: '2nd of 3', pilot: 'Nathan', others: ['Jess', 'Owen'] },
      { id: 'm2', day: 'Nov 26', won: true, place: 1, result: 'Won', pilot: 'Priya', others: ['Theo'] },
      { id: 'm1', day: 'Nov 19', won: false, place: null, result: 'Lost', pilot: 'Nathan', others: ['Theo'] },
    ]);
  });

  it('has nothing for a deck that has not played or no deck at all', () => {
    expect(deckGames(matches, 'd-none')).toEqual([]);
    expect(deckGames(matches, null)).toEqual([]);
    expect(deckGames(null, 'd-narset')).toEqual([]);
  });
});

describe('trends', () => {
  it('gives the pod its three figures', () => {
    expect(statsPodFigures({ total_games: 43, unique_winners: 5, avg_duration_minutes: 70.2 })).toEqual([
      { key: 'games', value: '43', label: 'Games' },
      { key: 'winners', value: '5', label: 'Different winners' },
      { key: 'length', value: '70m', label: 'Average game' },
    ]);
  });

  it('shows a dash for a pod with no timed games', () => {
    expect(statsPodFigures({ total_games: 2, unique_winners: 1, avg_duration_minutes: null })[2].value).toBe('—');
    expect(statsPodFigures(null).map((figure) => figure.value)).toEqual(['0', '0', '—']);
  });

  it('draws the Elo line on a three-tick axis of round numbers', () => {
    const chart = statsEloChart({
      history: [
        { elo: 1016, change: 16.2, date: '2026-10-01' },
        { elo: 1037, change: 21, date: '2026-10-08' },
        { elo: 1004, change: -33, date: '2026-11-01' },
        { elo: 981, change: -23, date: '2026-11-12' },
        { elo: 998, change: -7.6, date: '2026-12-04' },
      ],
      current_elo: 998,
    });
    expect(chart?.ticks).toEqual([
      { value: 1050, y: 0 },
      { value: 1000, y: 0.5 },
      { value: 950, y: 1 },
    ]);
    expect(chart?.points.map((point) => point.x)).toEqual([0, 0.25, 0.5, 0.75, 1]);
    expect(chart?.points[1].y).toBeCloseTo(0.13);
    expect(chart?.peak).toMatchObject({ elo: 1037, x: 0.25 });
    expect(chart?.last).toMatchObject({ elo: 998, x: 1 });
    expect(chart?.days).toEqual(['Oct 1', 'Nov 1', 'Dec 4']);
    expect(chart?.current).toBe(998);
    expect(chart?.change).toBe(-8);
  });

  it('keeps the middle tick round when the range is an odd number of steps', () => {
    const chart = statsEloChart({ history: [{ elo: 1010 }, { elo: 1120 }] });
    // 1000 to 1150 is three steps: one more is added under the line, where it had less room
    expect(chart?.ticks.map((tick) => tick.value)).toEqual([1150, 1050, 950]);
    const high = statsEloChart({ history: [{ elo: 1040 }, { elo: 1145 }] });
    expect(high?.ticks.map((tick) => tick.value)).toEqual([1200, 1100, 1000]);
  });

  it('gives the highest and lowest the rating has been, with their days', () => {
    const chart = statsEloChart({
      history: [
        { elo: 1012, date: '2026-10-01' },
        { elo: 1037, date: '2026-10-08' },
        { elo: 981, date: '2026-11-12' },
        { elo: 998, date: '2026-12-04' },
      ],
    });
    expect(chart?.range).toEqual({ peak: { elo: 1037, day: 'Oct 8' }, low: { elo: 981, day: 'Nov 12' } });
    expect(chart?.low).toMatchObject({ elo: 981 });
    // The latest game is the low: it keeps its own point rather than a second mark
    expect(statsEloChart({ history: [{ elo: 1010 }, { elo: 990 }] })?.low).toBeNull();
    // A rating that has not moved has no range
    expect(statsEloChart({ history: [{ elo: 1000 }, { elo: 1000 }] })?.range).toBeNull();
  });

  it('does not mark a peak that is also the latest game', () => {
    const chart = statsEloChart({ history: [{ elo: 1000, date: '2026-10-01' }, { elo: 1020, date: '2026-10-08' }] });
    expect(chart?.peak).toBeNull();
    expect(chart?.days).toEqual(['Oct 1', 'Oct 8']);
  });

  it('draws one game as a single point on a level axis', () => {
    const chart = statsEloChart({ history: [{ elo: 1000, change: 0, date: '2026-10-01' }] });
    expect(chart?.points).toEqual([{ x: 1, y: 0.5, elo: 1000, date: '2026-10-01' }]);
    expect(chart?.ticks.map((tick) => tick.value)).toEqual([1050, 1000, 950]);
    expect(chart?.days).toEqual(['Oct 1']);
  });

  it('has no chart without rated games', () => {
    expect(statsEloChart({ history: [] })).toBeNull();
    expect(statsEloChart(null)).toBeNull();
  });

  it('gives the win rate at each table size and marks the best', () => {
    const sizes = statsTableSizes({
      '5': { games: 12, wins: 0 },
      '3': { games: 4, wins: 1 },
      '4': { games: 18, wins: 8 },
      '6': { games: 0, wins: 0 },
    });
    expect(sizes.map((size) => [size.label, size.winRate, size.best])).toEqual([
      ['3 players', 25, false],
      ['4 players', 44, true],
      ['5 players', 0, false],
    ]);
  });

  it('marks no best size for a player who has not won', () => {
    expect(statsTableSizes({ '4': { games: 3, wins: 0 } }).some((size) => size.best)).toBe(false);
    expect(statsTableSizes(null)).toEqual([]);
  });

  it('splits the finishes down to the last place taken', () => {
    const split = statsFinishSplit({
      '1': { count: 9 },
      '2': { count: 14 },
      '3': { count: 5 },
      '4': { count: 4 },
      '5': { count: 2 },
      '6': { count: 0 },
    });
    expect(split.map((share) => [share.label, share.percent])).toEqual([
      ['1st', 26],
      ['2nd', 41],
      ['3rd', 15],
      ['4th', 12],
      ['5th', 6],
    ]);
  });

  it('keeps a place nobody finished in when a later one was taken', () => {
    expect(statsFinishSplit({ '1': { count: 1 }, '2': { count: 0 }, '3': { count: 1 } }).map((share) => share.percent)).toEqual([50, 0, 50]);
    expect(statsFinishSplit({ '1': { count: 0 } })).toEqual([]);
  });
});

describe('statsTierRows', () => {
  const decks = [
    { name: 'Counters Matter', games: 11, wins: 6, tier: 'S', players: ['Jess'], colors: ['W', 'R', 'G'] },
    { name: 'Zur Thing', games: 16, wins: 4, tier: 'B', players: ['Priya'], colors: ['W', 'U', 'B'] },
    { name: 'Elf Ball', games: 9, wins: 1, tier: 'D', players: ['Owen'], colors: ['W', 'G'] },
    { name: 'Graveyard Shift', games: 2, wins: 0, tier: '?', players: ['Kai'], colors: ['U', 'B', 'G'] },
  ];
  const board = [
    { deck_id: 'd1', deck_name: 'Counters Matter', commander: 'Marath, Will of the Wild', commander_image_url: 'https://art/marath.jpg' },
    { deck_id: 'd2', deck_name: 'Zur Thing', commander: 'Zur the Enchanter', commander_image_url: null },
  ];

  it('always shows S to C, D only when it has decks, and leaves out decks too new to place', () => {
    const rows = statsTierRows(decks, board);
    expect(rows.map((row) => [row.tier, row.band, row.rarity, row.decks.length])).toEqual([
      ['S', '35%+', 'mythic', 1],
      ['A', '28–35%', 'rare', 0],
      ['B', '22–28%', 'uncommon', 1],
      ['C', '15–22%', 'common', 0],
      ['D', '0–15%', 'common', 1],
    ]);
    expect(rows.flatMap((row) => row.decks.map((deck) => deck.name))).not.toContain('Graveyard Shift');
    expect(statsTierRows([], board).map((row) => row.tier)).toEqual(['S', 'A', 'B', 'C']);
  });

  it('joins art and ids in by deck name from an older server', () => {
    const [top, , middle, , bottom] = statsTierRows(decks, board);
    expect(top.decks[0]).toMatchObject({ key: 'Counters Matter', deckId: 'd1', art: 'https://art/marath.jpg', commander: 'Marath, Will of the Wild' });
    expect(middle.decks[0]).toMatchObject({ deckId: 'd2', art: null });
    expect(bottom.decks[0]).toMatchObject({ name: 'Elf Ball', deckId: null, art: null, games: 9, wins: 1 });
  });

  it('joins art and ids in by deck id, so two decks of one name stay apart', () => {
    const twins = [
      { deck_id: 'd3', name: 'Twin', games: 8, wins: 4, tier: 'S', players: ['Jess'], colors: ['G'] },
      { deck_id: 'd4', name: 'Twin', games: 8, wins: 1, tier: 'C', players: ['Owen'], colors: ['R'] },
      { deck_id: 'd9', name: 'Counters Matter', games: 6, wins: 2, tier: 'A', players: ['Kai'], colors: ['W'] },
    ];
    const art = [
      ...board,
      { deck_id: 'd4', deck_name: 'Twin', commander: 'Krenko, Mob Boss', commander_image_url: 'https://art/krenko.jpg' },
      { deck_id: 'd3', deck_name: 'Twin', commander: 'Ezuri, Renegade Leader', commander_image_url: 'https://art/ezuri.jpg' },
    ];
    const [top, second, , , fifth] = statsTierRows(twins, art);
    expect(top.decks[0]).toMatchObject({ key: 'd3', deckId: 'd3', art: 'https://art/ezuri.jpg', commander: 'Ezuri, Renegade Leader' });
    expect(fifth.decks[0]).toMatchObject({ key: 'd4', deckId: 'd4', art: 'https://art/krenko.jpg' });
    // Not on the board: no link, and no art from another deck of the same name
    expect(second.decks[0]).toMatchObject({ key: 'd9', deckId: null, art: null, commander: null });
  });

  it('places by win rate, not the server tier, from 5 games, best first in a row', () => {
    const played = [
      { deck_id: 'a', name: 'A', games: 10, wins: 3, tier: 'D' },
      { deck_id: 'b', name: 'B', games: 6, wins: 2, tier: 'S' },
      { deck_id: 'c', name: 'C', games: 5, wins: 1, tier: 'A' },
      { deck_id: 'd', name: 'D', games: 7, wins: 1, tier: 'B' },
      { deck_id: 'e', name: 'E', games: 4, wins: 4, tier: 'S' },
      { deck_id: 'f', name: 'F', games: 20, wins: 6, tier: 'C' },
    ];
    const rows = statsTierRows(played, []);
    expect(rows.map((row) => [row.tier, row.decks.map((deck) => deck.key)])).toEqual([
      ['S', []],
      ['A', ['b', 'f', 'a']],
      ['B', []],
      ['C', ['c']],
      ['D', ['d']],
    ]);
  });
});

describe('statsColoursPlayed', () => {
  const stats = {
    by_color: { W: { games: 85 }, U: { games: 97 }, B: { games: 76 }, R: { games: 117 }, G: { games: 60 } },
    by_color_count: {
      Colorless: { games: 10 },
      Mono: { games: 13 },
      '2-Color': { games: 71 },
      '3-Color': { games: 58 },
      '4-Color': { games: 19 },
      '5-Color': { games: 6 },
    },
  };

  it('gives each colour its share of the decks played, most played first', () => {
    expect(statsColoursPlayed(stats).map((share) => [share.name, share.percent])).toEqual([
      ['Red', 66],
      ['Blue', 55],
      ['White', 48],
      ['Black', 43],
      ['Green', 34],
      ['Colourless', 6],
    ]);
  });

  it('leaves out colours nobody played and keeps W U B R G order on a tie', () => {
    const shares = statsColoursPlayed({ by_color: { G: { games: 2 }, W: { games: 2 }, U: { games: 0 } }, by_color_count: { '2-Color': { games: 2 } } });
    expect(shares.map((share) => share.color)).toEqual(['W', 'G']);
  });

  it('is empty when nothing was played', () => {
    expect(statsColoursPlayed({ by_color: {}, by_color_count: {} })).toEqual([]);
    expect(statsColoursPlayed(null)).toEqual([]);
  });
});

describe('combat', () => {
  it('lists knockouts most first, each against the leader', () => {
    const rows = statsKnockouts([
      { player_id: 'n', player_name: 'Nathan', total_kills: 17 },
      { player_id: 'k', player_name: 'Kai', total_kills: 0 },
      { player_id: 'j', player_name: 'Jess', avatar: 'jess.jpg', total_kills: 24 },
    ]);
    expect(rows.map((row) => [row.name, row.knockouts])).toEqual([
      ['Jess', 24],
      ['Nathan', 17],
    ]);
    expect(rows[0].share).toBe(1);
    expect(rows[1].share).toBeCloseTo(0.708, 3);
    expect(rows[0].avatar).toBe('jess.jpg');
    expect(statsKnockouts(null)).toEqual([]);
  });

  const seat = (player: string, by?: string, type: string = 'kill') => ({
    player_id: player,
    player_name: player.toUpperCase(),
    eliminated_by_player_id: by ?? null,
    elimination_type: by || type === 'scoop' ? type : null,
  });
  const games = [
    { match_date: '2026-12-03', players: [seat('nathan'), seat('theo', 'nathan'), seat('owen', 'nathan')] },
    { match_date: '2026-11-26', players: [seat('nathan'), seat('theo', 'nathan'), seat('jess', undefined, 'scoop')] },
    { match_date: '2026-11-19', players: [seat('jess'), seat('owen', 'jess'), seat('nathan', 'jess')] },
    { match_date: '2026-09-10', players: [seat('nathan'), seat('owen', 'nathan'), seat('jess', 'nathan')] },
  ];

  it('names who each player knocks out most', () => {
    const targets = statsKnockoutTargets(games);
    expect(targets.nathan).toEqual({ id: 'theo', name: 'THEO', count: 2 });
    // Level on one each: the more recent knockout
    expect(targets.jess).toEqual({ id: 'owen', name: 'OWEN', count: 1 });
    expect(targets.theo).toBeUndefined();
  });

  it('breaks a tie towards the most recent knockout', () => {
    const targets = statsKnockoutTargets([...games, { match_date: '2026-09-01', players: [seat('nathan'), seat('owen', 'nathan')] }]);
    // Theo 2, Owen 3
    expect(targets.nathan.id).toBe('owen');
    const level = statsKnockoutTargets(games.slice(0, 2).concat(games.slice(3)));
    // Theo 2, Owen 2: Theo was knocked out in the newest game first
    expect(level.nathan).toMatchObject({ id: 'theo', count: 2 });
  });

  it('keeps to a season\'s days', () => {
    const season = statsKnockoutTargets(games, { start: '2026-10-01', end: '2026-12-31' });
    expect(season.nathan).toEqual({ id: 'theo', name: 'THEO', count: 2 });
    const before = statsKnockoutTargets(games, { end: '2026-09-30' });
    expect(Object.keys(before)).toEqual(['nathan']);
    expect(before.nathan.count).toBe(1);
  });

  it('does not count a scoop or a knockout nobody is named for', () => {
    const targets = statsKnockoutTargets([
      { match_date: '2026-12-03', players: [seat('a'), seat('b', undefined, 'scoop'), { player_id: 'c', elimination_type: 'kill' }] },
    ]);
    expect(targets).toEqual({});
    expect(statsKnockoutTargets(null)).toEqual({});
  });
});

describe('rivals', () => {
  const data = {
    players: [
      { id: 'owen', name: 'Owen' },
      { id: 'jess', name: 'Jess' },
      { id: 'nathan', name: 'Nathan' },
      { id: 'kai', name: 'Kai' },
    ],
    matchups: {
      owen: { jess: { wins: 5, losses: 12, games: 28 }, nathan: { wins: 4, losses: 5, games: 27 }, kai: { wins: 0, losses: 0, games: 2 } },
      jess: { owen: { wins: 12, losses: 5, games: 28 }, nathan: { wins: 7, losses: 4, games: 26 }, kai: { wins: 1, losses: 0, games: 1 } },
      nathan: { owen: { wins: 5, losses: 4, games: 27 }, jess: { wins: 4, losses: 7, games: 26 }, kai: { wins: 1, losses: 0, games: 1 } },
      kai: { owen: { wins: 0, losses: 0, games: 2 }, jess: { wins: 0, losses: 1, games: 1 }, nathan: { wins: 0, losses: 1, games: 1 } },
    },
  };

  it('orders the players by how they do against everyone', () => {
    expect(statsMatrix(data).players.map((player) => player.name)).toEqual(['Jess', 'Nathan', 'Owen']);
  });

  it('leaves out a player short of the games needed with everybody, keeping their records', () => {
    const matrix = statsMatrix(data);
    expect(matrix.players.some((player) => player.id === 'kai')).toBe(false);
    expect(matrix.cells.kai.jess).toEqual({ wins: 0, losses: 1, games: 1, percent: null });
  });

  it('gives each pairing the row player\'s share of the games one of the two won', () => {
    const { cells } = statsMatrix(data);
    expect(cells.jess.nathan).toEqual({ wins: 7, losses: 4, games: 26, percent: 64 });
    expect(cells.nathan.jess).toEqual({ wins: 4, losses: 7, games: 26, percent: 36 });
    expect(cells.jess.jess).toBeUndefined();
  });

  it('gives no rate to a pairing short of the games needed, or with nothing decided', () => {
    const { cells } = statsMatrix(data);
    expect(STATS_MATRIX_MIN_GAMES).toBe(4);
    expect(cells.jess.kai.percent).toBeNull();
    expect(cells.kai.owen.percent).toBeNull();
    const undecided = statsMatrix({ players: data.players.slice(0, 2), matchups: { owen: { jess: { wins: 0, losses: 0, games: 6 } } } });
    expect(undecided.cells.owen.jess.percent).toBeNull();
    expect(undecided.cells.jess.owen).toEqual({ wins: 0, losses: 0, games: 0, percent: null });
    expect(undecided.players).toEqual([]);
  });

  it('is empty for a pod with no games', () => {
    expect(statsMatrix({ players: [], matchups: {} })).toEqual({ players: [], cells: {} });
    expect(statsMatrix(null).players).toEqual([]);
  });

  it('tints a cell by its rate', () => {
    expect(statsMatrixTint(62)).toEqual({ strength: 0.62, inverse: true });
    expect(statsMatrixTint(50)).toEqual({ strength: 0.42, inverse: false });
    expect(statsMatrixTint(29)).toEqual({ strength: 0.07, inverse: false });
    expect(statsMatrixTint(10)).toEqual({ strength: 0, inverse: false });
    expect(statsMatrixTint(100)).toEqual({ strength: 1, inverse: true });
    expect(statsMatrixTint(null)).toEqual({ strength: 0, inverse: false });
  });

  it('keeps dark numbers longer on the day accent', () => {
    expect(statsMatrixTint(62, 'day')).toEqual({ strength: 0.62, inverse: false });
    expect(statsMatrixTint(75, 'day')).toEqual({ strength: 0.83, inverse: false });
    expect(statsMatrixTint(76, 'day')).toEqual({ strength: 0.85, inverse: true });
    expect(statsMatrixTint(100, 'day')).toEqual({ strength: 1, inverse: true });
  });

  const partners = [
    { player_id: 'theo', player_name: 'Theo', games_together: 28, my_wins: 8, their_wins: 5 },
    { player_id: 'jess', player_name: 'Jess', avatar: 'jess.jpg', games_together: 26, my_wins: 4, their_wins: 7 },
    { player_id: 'kai', player_name: 'Kai', games_together: 1, my_wins: 1, their_wins: 0 },
  ];

  it('sets you against each player in the matrix\'s order', () => {
    expect(statsHeadToHeads(partners, ['jess', 'priya', 'nathan', 'theo', 'kai'])).toEqual([
      { id: 'jess', name: 'Jess', avatar: 'jess.jpg', games: 26, mine: 4, theirs: 7 },
      { id: 'theo', name: 'Theo', avatar: null, games: 28, mine: 8, theirs: 5 },
      { id: 'kai', name: 'Kai', avatar: null, games: 1, mine: 1, theirs: 0 },
    ]);
  });

  it('falls back to most games first', () => {
    expect(statsHeadToHeads(partners).map((row) => row.name)).toEqual(['Theo', 'Jess', 'Kai']);
    expect(statsHeadToHeads(null)).toEqual([]);
  });
});

describe('insights', () => {
  it('maps the API\'s icon names onto the icon set', () => {
    expect(statsInsightIcon({ icon: 'flame' })).toBe('bolt');
    expect(statsInsightIcon({ icon: 'trending-up' })).toBe('stats');
    expect(statsInsightIcon({ icon: 'snowflake' })).toBe('pause');
    expect(statsInsightIcon({ icon: 'crown' })).toBe('crown');
    expect(statsInsightIcon({ icon: 'clock' })).toBe('timer');
    expect(statsInsightIcon({ icon: 'something-new' })).toBe('stats');
    expect(statsInsightIcon(null)).toBe('stats');
  });

  it('puts a word on the variety score', () => {
    expect([83, 80, 79, 60, 40, 39, 0].map(statsVarietyWord)).toEqual(['Excellent', 'Excellent', 'Good', 'Good', 'Fair', 'Low', 'Low']);
    expect(statsVarietyWord(null)).toBe('Low');
  });

  it('says how long ago the last game was', () => {
    expect([0, 1, 3].map(statsLastGame)).toEqual(['Today', 'Yesterday', '3d ago']);
    expect(statsLastGame(null)).toBe('—');
  });

  it('lays the calendar out in weeks with a label over each month', () => {
    // 1 December 2025 is a Monday; the list starts on Monday 24 November
    const days = Array.from({ length: 17 }, (_, index) => {
      const day = 24 + index;
      const inNovember = day <= 30;
      return {
        date: inNovember ? `2025-11-${day}` : `2025-12-${String(day - 30).padStart(2, '0')}`,
        count: index === 3 ? 4 : index === 9 ? 1 : 0,
        month: inNovember ? 11 : 12,
      };
    });
    const calendar = statsCalendar(days);
    expect(calendar.weeks.map((week) => week.length)).toEqual([7, 7, 3]);
    expect(calendar.months).toEqual([
      { label: 'Nov', week: 0 },
      { label: 'Dec', week: 1 },
    ]);
    expect(calendar.max).toBe(4);
  });

  it('labels a month that starts mid-week over its first whole week', () => {
    const days = [
      { date: '2026-01-30', count: 0, month: 1 },
      { date: '2026-01-31', count: 0, month: 1 },
      { date: '2026-02-01', count: 0, month: 2 },
      { date: '2026-02-02', count: 0, month: 2 },
      { date: '2026-02-03', count: 0, month: 2 },
      { date: '2026-02-04', count: 0, month: 2 },
      { date: '2026-02-05', count: 0, month: 2 },
      { date: '2026-02-06', count: 2, month: 2 },
    ];
    expect(statsCalendar(days).months).toEqual([
      { label: 'Jan', week: 0 },
      { label: 'Feb', week: 1 },
    ]);
    expect(statsCalendar([])).toEqual({ weeks: [], months: [], max: 0 });
  });

  it('grades a day against the busiest', () => {
    expect([0, 1, 2, 3, 4].map((count) => statsCalendarLevel(count, 4))).toEqual([0, 1, 2, 3, 4]);
    expect(statsCalendarLevel(1, 1)).toBe(4);
    expect(statsCalendarLevel(2, 0)).toBe(4);
  });
});

describe('statsMatrixNames', () => {
  it('uses first names, adding a letter only where two players share one', () => {
    const names = statsMatrixNames([
      { id: 'a', name: 'Nathan Turner' },
      { id: 'b', name: 'Chris Bell' },
      { id: 'c', name: 'chris Lane' },
      { id: 'd', name: 'Priya' },
      { id: 'e', name: '  Jess   Moss ' },
      { id: 'f', name: '' },
    ]);
    expect([...names.values()]).toEqual(['Nathan', 'Chris B', 'chris L', 'Priya', 'Jess', '?']);
  });
});

describe('statsRivalHighlights', () => {
  const partner = (id: string, name: string, games: number, mine: number, theirs: number) => ({
    player_id: id, player_name: name, avatar: null, games_together: games, my_wins: mine, their_wins: theirs,
  });

  it('maps best partner and nemesis with your win rate in your games together', () => {
    const { bestPartner, nemesis } = statsRivalHighlights({ best_partner: partner('t', 'Theo', 13, 8, 5), nemesis: partner('j', 'Jess', 11, 4, 7) });
    expect(bestPartner).toMatchObject({ id: 't', name: 'Theo', games: 13, mine: 8, theirs: 5, percent: 62 });
    expect(nemesis).toMatchObject({ id: 'j', name: 'Jess', theirs: 7 });
  });

  it('has neither when the answer has none, and no nemesis who never beat you', () => {
    expect(statsRivalHighlights(null)).toEqual({ bestPartner: null, nemesis: null });
    expect(statsRivalHighlights({ best_partner: null, nemesis: partner('o', 'Owen', 5, 5, 0) }).nemesis).toBeNull();
  });
});

describe('statsFirstSeat', () => {
  it('sets going first against the rest and marks the better one', () => {
    const first = statsFirstSeat({ as_first: { games: 12, wins: 4 }, not_first: { games: 40, wins: 10 } });
    expect(first?.rows.map((row) => [row.label, row.winRate, row.best])).toEqual([
      ['First', 33, true],
      ['Not first', 25, false],
    ]);
    expect(first?.gap).toBe(8);
  });

  it('waits for games of each kind', () => {
    expect(statsFirstSeat({ as_first: { games: 0, wins: 0 }, not_first: { games: 9, wins: 2 } })).toBeNull();
    expect(statsFirstSeat(null)).toBeNull();
  });
});

describe('colour win rates', () => {
  const stats = {
    by_color: {
      W: { games: 10, wins: 2 },
      U: { games: 8, wins: 4 },
      B: { games: 0, wins: 0 },
      R: { games: 2, wins: 2 },
      G: { games: 10, wins: 3 },
    },
    by_color_count: { Mono: { games: 6, wins: 1 }, '2-Color': { games: 9, wins: 4 }, Colorless: { games: 1, wins: 0 } },
    meta_composition: { UW: { count: 5 }, R: { count: 3 }, C: { count: 1 }, BGU: { count: 1 } },
  };

  it('ranks the colours played by win rate, with too few games never the best', () => {
    const rows = statsColourWinRates(stats);
    expect(rows.map((row) => [row.color, row.winRate, row.best])).toEqual([
      ['R', 100, false],
      ['U', 50, true],
      ['G', 30, false],
      ['W', 20, false],
    ]);
  });

  it('gives colour counts fewest first', () => {
    expect(statsColourCountWinRates(stats).map((row) => [row.label, row.winRate, row.best])).toEqual([
      ['Colourless', 0, false],
      ['Mono', 17, false],
      ['2 colours', 44, true],
    ]);
  });

  it('names the identities played most', () => {
    expect(statsTopIdentities(stats, 3)).toEqual([
      { colors: 'WU', name: 'Azorius', count: 5, percent: 50, bar: 100 },
      { colors: 'R', name: 'Mono-Red', count: 3, percent: 30, bar: 60 },
      { colors: 'C', name: 'Colourless', count: 1, percent: 10, bar: 20 },
    ]);
  });
});
