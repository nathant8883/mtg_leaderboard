import { describe, expect, it } from 'vitest';
import {
  DECK_TABS,
  POWER_LIST_TITLES,
  deckTabs,
  filterRankings,
  againstRows,
  opponentRecord,
  powerFill,
  powerFilters,
  powerListRows,
  powerRank,
  powerText,
  metaText,
  pilotText,
  rankHasList,
  chartDecks,
  performanceText,
  powerFigures,
  rarityForPlace,
  saltTitle,
  stripDots,
  saltStrip,
  powerExplainer,
  comboOddsText,
  saltVerdict,
  saltVerdictText,
  POWER_EXPLAINER_KEYS,
  POWER_AXIS,
  stripLeft,
  POWER_BANDS,
  powerBand,
  DOT_CHART,
  DOT_FADED,
  LADDER,
  RANK_FEW,
  dotBottom,
  dotChartHeight,
  dotColumn,
  dotFaded,
  dotLeft,
  dotRiseDelay,
  dotRiseFrame,
  findDecks,
  ladderColumns,
  ladderTile,
  peekPlace,
  powerDotChart,
  powerMove,
  powerOpeningMs,
  rankBracket,
  rankBracketOf,
  rankListRows,
  rankText,
  rungHeight,
  rungOf,
  rankGroups,
  rankLean,
  rankRevealDelay,
  rankRevealFrame,
  BREAKDOWN_PIECES,
  POWER_LAND,
  bandSegments,
  landPassing,
  powerBreakdown,
  powerLandEnd,
  powerLandFrame,
  powerLandSum,
  powerLeft,
  powerRuleRows,
  powerTiles,
  powerTrend,
  saltCard,
  saltDots,
  saltVerdictTone,
  type PowerPrecons,
  type PowerSalt,
  type DeckBracket,
  type DeckPower,
  type PowerRankedDeck,
} from '../src';

function power(over: Partial<DeckPower> = {}): DeckPower {
  return {
    power: 6.4, list: 6.1, results: 6.8, games: 12, wins: 4, expected_wins: 3.1, vs_meta: 0.075, performance: 'even',
    rank: 3, ranked_of: 24, pod: [], card_count: 100, average_mana_value: 2.64,
    components: [
      { key: 'fast_mana', count: 2, cards: ['Mana Vault', 'Chrome Mox'] },
      { key: 'tutors', count: 0, cards: [] },
      { key: 'interaction', count: 11, cards: ['Counterspell'] },
      { key: 'free_interaction', count: 1, cards: ['Force of Will'] },
      { key: 'draw_engines', count: 5, cards: ['Rhystic Study'] },
      { key: 'ramp', count: 12, cards: ['Arcane Signet'] },
    ],
    synergy: 0.124, mana_base: { score: 7.4, lands: 36.4, recommended_lands: 38.6, untapped: 0.86, sources: 0.913 },
    salt: null, opponents: [], cards_hidden: false, precons: null, history: null, pilot: null,
    ...over,
  };
}

function bracket(over: Partial<DeckBracket> = {}): DeckBracket {
  return {
    bracket: 3, reasons: ['game_changers'], game_changers: ['Smothering Tithe'], extra_turns: [],
    mass_land_denial: [], tutors: [], combos: [{ cards: ['A', 'B'], two_card: true, results: [] }],
    counts: { game_changers: 1, extra_turns: 0, mass_land_denial: 0, tutors: 0, combos: 1 },
    cards_hidden: false, spellbook: true, source: 'moxfield',
    ...over,
  };
}

describe('deckTabs', () => {
  it('shows all four tabs when the list can be opened', () => {
    expect(DECK_TABS).toEqual(['list', 'stats', 'power', 'history']);
    expect(deckTabs(true, false)).toEqual(['list', 'stats', 'power', 'history']);
  });
  it('shows Stats and Power for a hidden list', () => {
    expect(deckTabs(false, true)).toEqual(['stats', 'power']);
  });
  it('shows Power alone with no list', () => {
    expect(deckTabs(false, false)).toEqual(['power']);
  });
});

describe('powerListRows', () => {
  it('gives thirteen rows in order with their titles, zero rows kept', () => {
    const rows = powerListRows(power(), bracket());
    expect(rows.map((r) => r.title)).toEqual([
      'Game Changers', 'Combos', 'Fast mana', 'Tutors', 'Interaction', 'Free interaction',
      'Card draw', 'Ramp', 'Avg mana value', 'Mana base', 'Synergy', 'Mass land denial', 'Extra turns',
    ]);
    expect(rows.map((r) => r.key)).toEqual(Object.keys(POWER_LIST_TITLES));
    const tutors = rows.find((r) => r.key === 'tutors')!;
    expect(tutors.count).toBe(0);
    expect(tutors.value).toBe('0');
    expect(tutors.groups).toEqual([]);
  });
  it('writes the mana base on the 0 to 10 scale and opens its drawer', () => {
    const row = powerListRows(power(), bracket()).find((r) => r.key === 'mana_base')!;
    expect(row).toMatchObject({ title: 'Mana base', value: '7.4', count: 7.4, marked: false, groups: [], explain: 'mana_base' });
    const none = powerListRows(power({ mana_base: null }), bracket()).find((r) => r.key === 'mana_base')!;
    expect(none).toMatchObject({ value: '–', count: 0, explain: 'mana_base' });
    const empty = powerListRows(power({ mana_base: { score: 0, lands: 20, recommended_lands: 40, untapped: 0.3, sources: 0.5 } }), bracket());
    expect(empty.find((r) => r.key === 'mana_base')).toMatchObject({ value: '0.0', count: 0 });
  });
  it('writes synergy as a signed percentage, greyed at 0% and when absent', () => {
    const rows = (synergy: number | null) => powerListRows(power({ synergy }), bracket()).find((r) => r.key === 'synergy')!;
    expect(rows(0.124)).toMatchObject({ title: 'Synergy', value: '+12%', count: 12, groups: [], explain: 'synergy' });
    expect(rows(-0.031)).toMatchObject({ value: '−3%', count: 3 });
    expect(rows(0.002)).toMatchObject({ value: '0%', count: 0 });
    expect(rows(null)).toMatchObject({ value: '–', count: 0, explain: 'synergy' });
  });
  it('keeps synergy and the mana base for a hidden list, with nothing to open', () => {
    const p = power({ cards_hidden: true, components: power().components.map((c) => ({ ...c, cards: [] })) });
    const rows = powerListRows(p, bracket({ cards_hidden: true }));
    expect(rows.find((r) => r.key === 'synergy')).toMatchObject({ value: '+12%', groups: [] });
    expect(rows.find((r) => r.key === 'mana_base')).toMatchObject({ value: '7.4', groups: [] });
  });
  it('opens a drawer from combos, synergy and the mana base', () => {
    const explained = powerListRows(power(), bracket()).filter((r) => r.explain != null).map((r) => r.key);
    expect(explained).toEqual(['combos', 'mana_base', 'synergy']);
  });
  it('writes the combo odds by turn 6 and still opens the combo strips', () => {
    const odds = (combo_odds: number | null, b = bracket()) =>
      powerListRows(power({ components: [...power().components, { key: 'combos', count: 1, cards: [], combo_odds }] }), b)
        .find((r) => r.key === 'combos')!;
    expect(odds(0.183)).toMatchObject({ value: '18% by turn 6', count: 1, groups: [['A', 'B']], explain: 'combos' });
    expect(odds(0.004).value).toBe('0% by turn 6');
    expect(odds(null).value).toBe('–');
    const none = bracket({ combos: [], counts: { game_changers: 1, extra_turns: 0, mass_land_denial: 0, tutors: 0, combos: 0 } });
    expect(odds(0, none)).toMatchObject({ value: '–', count: 0, groups: [] });
    expect(comboOddsText(0.5, 2)).toBe('50% by turn 6');
    expect(comboOddsText(0.5, 0)).toBe('–');
  });
  it('writes the average mana value as the Stats tab does, with nothing to open', () => {
    const row = powerListRows(power(), bracket()).find((r) => r.key === 'curve')!;
    expect(row).toMatchObject({ value: '2.6', marked: false, groups: [] });
    expect(row.count).toBeGreaterThan(0);
    const none = powerListRows(power({ average_mana_value: null }), bracket()).find((r) => r.key === 'curve')!;
    expect(none).toMatchObject({ value: '–', count: 0 });
  });
  it('takes bracket rows from the bracket and role rows from power', () => {
    const rows = powerListRows(power(), bracket());
    const gc = rows.find((r) => r.key === 'game_changers')!;
    expect(gc).toMatchObject({ count: 1, marked: true, groups: [['Smothering Tithe']] });
    const combos = rows.find((r) => r.key === 'combos')!;
    expect(combos).toMatchObject({ count: 1, marked: false, groups: [['A', 'B']] });
    const fast = rows.find((r) => r.key === 'fast_mana')!;
    expect(fast).toMatchObject({ count: 2, value: '2', marked: false, groups: [['Mana Vault', 'Chrome Mox']] });
  });
  it('marks Combos for two-card combos', () => {
    const rows = powerListRows(power(), bracket({ reasons: ['two_card_combos'] }));
    expect(rows.find((r) => r.key === 'combos')!.marked).toBe(true);
  });
  it('leaves Combos unmarked without two-card combos', () => {
    expect(powerListRows(power(), bracket({ reasons: [] })).find((r) => r.key === 'combos')!.marked).toBe(false);
  });
  it('keeps counts and drops names for a hidden list', () => {
    const hidden = bracket({
      game_changers: [], combos: [], cards_hidden: true,
      counts: { game_changers: 2, extra_turns: 0, mass_land_denial: 0, tutors: 0, combos: 1 },
    });
    const p = power({ cards_hidden: true, components: power().components.map((c) => ({ ...c, cards: [] })) });
    const rows = powerListRows(p, hidden);
    expect(rows.find((r) => r.key === 'game_changers')).toMatchObject({ count: 2, groups: [] });
    expect(rows.find((r) => r.key === 'combos')).toMatchObject({ count: 1, groups: [] });
    expect(rows.find((r) => r.key === 'interaction')).toMatchObject({ count: 11, groups: [] });
  });
  it('gives zero bracket rows without a bracket', () => {
    const rows = powerListRows(power(), null);
    expect(rows.find((r) => r.key === 'game_changers')).toMatchObject({ count: 0, marked: false, groups: [] });
  });
});

describe('stripDots', () => {
  const dots = [
    { deck_id: 'a', player_id: 'me', power: 10 },
    { deck_id: 'b', player_id: 'you', power: 5.5 },
    { deck_id: 'c', player_id: 'you', power: 1 },
    { deck_id: 'd', player_id: 'me', power: 0.2 },
  ];
  it('places 1, 5.5 and 10 at 0, 50 and 100, clamped', () => {
    const out = stripDots(dots, null, null);
    expect(out.map((d) => d.left)).toEqual([100, 50, 0, 0]);
  });
  it("draws this deck's dot last and marks the viewer's decks", () => {
    const out = stripDots(dots, 'b', 'me');
    expect(out[out.length - 1]).toEqual({ left: 50, kind: 'deck' });
    expect(out.slice(0, 3).map((d) => d.kind)).toEqual(['mine', 'other', 'mine']);
  });
  it('places dots on another scale when given one', () => {
    const out = stripDots([{ deck_id: 'a', player_id: 'p', power: 35 }], null, null, { min: 0, max: 70, labels: [] });
    expect(out[0].left).toBe(50);
    expect(POWER_AXIS).toEqual({ min: 1, max: 10, labels: ['1', '5', '10'] });
  });
});

describe('saltStrip', () => {
  function salt(over: Partial<PowerSalt> = {}): PowerSalt {
    return {
      top: 3.1, items: [], total: 41.3, rank: 2, ranked_of: 3,
      pod: [
        { deck_id: 'x', player_id: 'p1', salt: 62.4 },
        { deck_id: 'me', player_id: 'p2', salt: 41.3 },
        { deck_id: 'y', player_id: 'p1', salt: 12 },
      ],
      ...over,
    };
  }
  it("runs from 0 to the pod's saltiest deck, up to the next ten", () => {
    const strip = saltStrip(salt(), 'me')!;
    expect(strip.axis).toEqual({ min: 0, max: 70, labels: ['0', '35', '70'] });
    expect(strip.dots.map((d) => [d.deck_id, d.power])).toEqual([['x', 62.4], ['me', 41.3], ['y', 12]]);
  });
  it('is just this deck outside a pod, and nothing without a Salt Sum', () => {
    const alone = saltStrip(salt({ rank: null, ranked_of: 0, pod: [] }), 'me')!;
    expect(alone.dots).toEqual([{ deck_id: 'me', player_id: '', power: 41.3 }]);
    expect(alone.axis.max).toBe(50);
    expect(saltStrip(salt({ total: null, rank: null, pod: [] }), 'me')).toBeNull();
    expect(saltStrip(salt({ total: 0, rank: 4, pod: [{ deck_id: 'me', player_id: 'p', salt: 0 }] }), 'me')!.axis.max).toBe(10);
  });
});

describe('rank, salt, record and numbers', () => {
  it('gives the rank with its rarity for the top three', () => {
    expect(powerRank(3)).toEqual({ text: '3rd', rarity: rarityForPlace(3) });
    expect(powerRank(1)).toEqual({ text: '1st', rarity: 'mythic' });
    expect(powerRank(7)).toEqual({ text: '7th', rarity: null });
    expect(powerRank(null)).toBeNull();
  });
  it('joins a combo with plus signs', () => {
    expect(saltTitle({ kind: 'combo', cards: ["Thassa's Oracle", 'Demonic Consultation'], salt: 2.4 }))
      .toBe("Thassa's Oracle + Demonic Consultation");
    expect(saltTitle({ kind: 'card', cards: ['Rhystic Study'], salt: 2.82 })).toBe('Rhystic Study');
  });
  it('leaves out a deck faced only in games a third deck won', () => {
    const faced = (id: string, wins: number, theirs: number) =>
      ({ deck_id: id, deck_name: id, player_name: 'P', commander_image_url: null, games: 3, wins, their_wins: theirs, results: [] });
    expect(againstRows([faced('a', 1, 0), faced('b', 0, 0), faced('c', 0, 2)]).map((o) => o.deck_id)).toEqual(['a', 'c']);
  });

  it('writes a record with an en dash', () => {
    expect(opponentRecord({ deck_id: 'x', deck_name: 'X', player_name: 'P', commander_image_url: null, games: 9, wins: 4, their_wins: 3, results: [] }))
      .toBe('4–3');
  });
  it('shows one decimal or a dash', () => {
    expect(powerText(6)).toBe('6.0');
    expect(powerText(6.44)).toBe('6.4');
    expect(powerText(null)).toBe('–');
  });
  it('gives Breakdown the record, expected wins and edge', () => {
    expect(powerFigures(power({ games: 17, wins: 6, expected_wins: 4.5, vs_meta: 0.088 }))).toEqual([
      { key: 'record', label: 'Record', value: '6–11' },
      { key: 'expected', label: 'Expected wins', value: '4.5' },
      { key: 'meta', label: 'Edge', value: '+9%' },
    ]);
    expect(powerFigures(power({ games: 0, wins: 0, expected_wins: null, vs_meta: null })).map((f) => f.value)).toEqual(['0–0', '–', '–']);
  });
  it('leaves the owner out of the figures: the skill shapes the games, it is not part of the sum', () => {
    expect(powerFigures(power({ pilot: 3.5 })).map((f) => f.key)).toEqual(['record', 'expected', 'meta']);
  });
  it('writes a pilot as signed power points with a real minus', () => {
    expect(pilotText(3.48)).toBe('+3.5');
    expect(pilotText(-1.2)).toBe('−1.2');
    expect(pilotText(-0.04)).toBe('0.0');
    expect(pilotText(0)).toBe('0.0');
    expect(pilotText(null)).toBeNull();
    expect(pilotText(undefined)).toBeNull();
    expect(pilotText(Number.NaN)).toBeNull();
  });
  it('says how the deck does against the meta', () => {
    expect(performanceText('over')).toBe('Overperforming');
    expect(performanceText('under')).toBe('Underperforming');
    expect(performanceText('even')).toBe('On par');
    expect(performanceText(null)).toBeNull();
  });
  it('writes vs meta as signed whole percentage points', () => {
    expect(metaText(0.083)).toBe('+8%');
    expect(metaText(-0.031)).toBe('−3%');
    expect(metaText(0.004)).toBe('0%');
    expect(metaText(-0.004)).toBe('0%');
    expect(metaText(null)).toBe('–');
  });
  it('fills a meter to value × 10%', () => {
    expect(powerFill(6.4)).toBeCloseTo(64);
    expect(powerFill(null)).toBe(0);
    expect(powerFill(12)).toBe(100);
  });
});

describe('rankings filters', () => {
  const deck = (id: string, player: string, power: number, b: number | null): PowerRankedDeck => ({
    deck_id: id, deck_name: id, commander: id, commander_image_url: null, player_id: player, player_name: player, power, bracket: b, move: null,
  });
  const decks = [deck('a', 'me', 9, 4), deck('b', 'you', 8, 3), deck('c', 'me', 7, null), deck('d', 'you', 6, 3)];
  it('offers All decks and Mine; the groups take the brackets', () => {
    expect(powerFilters()).toEqual([
      { value: 'all', label: 'All decks' },
      { value: 'mine', label: 'Mine' },
    ]);
  });
  it('keeps pod ranks when filtered', () => {
    expect(filterRankings(decks, 'mine', 'me').map(({ deck, rank }) => [deck.deck_id, rank])).toEqual([['a', 1], ['c', 3]]);
    expect(filterRankings(decks, 'all', null).map(({ rank }) => rank)).toEqual([1, 2, 3, 4]);
    expect(filterRankings(decks, 'mine', null)).toEqual([]);
  });
});

describe('the bracket band', () => {
  it('gives each bracket its share of 1 to 10, a boundary going up', () => {
    expect([1, 2.9, 3, 4.9, 5, 6.9, 7, 8.9, 9, 10].map(powerBand)).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
    expect(POWER_BANDS.map((b) => b.to - b.from)).toEqual([2, 2, 2, 2, 1]);
  });
  it('puts 1 to 10 along the track and each power in its bracket', () => {
    expect(powerLeft(1)).toBe(0);
    expect(powerLeft(10)).toBe(100);
    expect(powerLeft(5.5)).toBeCloseTo(50);
    expect([1, 2.9, 3, 4.99, 5, 6.1, 7, 8.9, 9, 10].map(powerBand)).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
  });
  it('lights one bracket, the others either side of it', () => {
    const segments = bandSegments(4);
    expect(segments.map((s) => s.state)).toEqual(['below', 'below', 'below', 'lit', 'above']);
    expect(segments.map((s) => s.share)).toEqual([2, 2, 2, 2, 1]);
    expect(bandSegments(null).every((s) => s.state === 'above')).toBe(true);
    expect(segments[0].left).toBe(0);
    expect(segments[4].right).toBe(100);
  });
});

describe('the dot chart', () => {
  const deck = (id: string, player: string, power: number) => ({ deck_id: id, deck_name: id, player_id: player, power });

  it('stacks each deck in the column its power falls in, lowest first and the viewer\'s first among equals', () => {
    const chart = powerDotChart([deck('b', 'you', 5.5), deck('a', 'you', 5.5), deck('mine', 'me', 5.5), deck('high', 'you', 10), deck('low', 'you', 1), deck('c', 'you', 5.4)], 'me');
    expect(chart.dots.map((d) => [d.deck_id, d.column, d.level, d.mine, d.bracket])).toEqual([
      ['low', 0, 0, false, 1],
      ['c', 22, 0, false, 3],
      ['mine', 22, 1, true, 3],
      ['a', 22, 2, false, 3],
      ['b', 22, 3, false, 3],
      ['high', 44, 0, false, 5],
    ]);
    expect(chart.levels).toBe(4);
    expect(dotChartHeight(chart.levels)).toBe(4 * 7 + 2);
    expect(dotBottom(0)).toBe(2);
    expect(dotBottom(3)).toBe(2 + 3 * DOT_CHART.step);
    expect(powerDotChart([], 'me')).toEqual({ dots: [], levels: 0 });
  });

  it('cuts 1 to 10 into 45 columns and places them across the chart', () => {
    expect([1, 1.19, 1.2, 5.5, 9.99, 10, 11, 0].map(dotColumn)).toEqual([0, 0, 1, 22, 44, 44, 44, 0]);
    expect(dotLeft(0, 350)).toBe(1);
    expect(dotLeft(9, 350)).toBeCloseTo(71);
  });

  it('fades the dots the page is not showing: another bracket, someone else\'s on Mine, what search missed', () => {
    const dot = { deck_id: 'a', mine: false, bracket: 3 as const };
    const all = { bracket: null, mine: false, found: null };
    expect(dotFaded(dot, all)).toBe(false);
    expect(dotFaded(dot, { ...all, bracket: 3 })).toBe(false);
    expect(dotFaded(dot, { ...all, bracket: 4 })).toBe(true);
    expect(dotFaded(dot, { ...all, mine: true })).toBe(true);
    expect(dotFaded({ ...dot, mine: true }, { ...all, mine: true })).toBe(false);
    expect(dotFaded(dot, { ...all, found: new Set(['b']) })).toBe(true);
    expect(dotFaded(dot, { ...all, found: new Set(['a']) })).toBe(false);
    expect(DOT_FADED).toBe(0.22);
  });

  it('raises the dots column by column, bottom up, then the brackets', () => {
    expect(dotRiseDelay({ column: 3, level: 2 })).toBe(150 + 3 * 22 + 2 * 30);
    expect(dotRiseFrame(0, { column: 0, level: 0 })).toEqual({ opacity: 0, y: 16 });
    expect(dotRiseFrame(150 + 260, { column: 0, level: 0 })).toEqual({ opacity: 1, y: 0 });
    expect(dotRiseFrame(150 + 130, { column: 0, level: 0 }).opacity).toBeCloseTo(0.875);
    expect(rankRevealDelay(2)).toBe(1880);
    expect(rankRevealFrame(0, 0)).toEqual({ opacity: 0, y: 14 });
    expect(rankRevealFrame(1700 + 380, 0)).toEqual({ opacity: 1, y: 0 });
  });

  it('runs the opening until the last dot and the last bracket are in', () => {
    const tall = powerDotChart(Array.from({ length: 30 }, (_, i) => deck(`d${i}`, 'you', 9.9)), null);
    expect(powerOpeningMs(tall, 0)).toBe(150 + 44 * 22 + 29 * 30 + 260);
    expect(powerOpeningMs(tall, 4)).toBe(1700 + 4 * 90 + 380);
    const few = powerDotChart([deck('a', 'you', 2)], null);
    expect(powerOpeningMs(few, 4)).toBe(1700 + 4 * 90 + 380);
    expect(powerOpeningMs({ dots: [], levels: 0 }, 0)).toBe(1700 + 380);
  });
});

describe('rank groups', () => {
  const deck = (id: string, player: string, power: number, move: number | null = null, name = id): PowerRankedDeck => ({
    deck_id: id, deck_name: name, commander: `${id} commander`, commander_image_url: null, player_id: player, player_name: player, power, bracket: null, move,
  });
  const decks = [
    deck('zur', 'theo', 9.2, 0.2), deck('wheel', 'theo', 8.2), deck('ninja', 'me', 7.3, 0.2),
    deck('goblin', 'owen', 6.9, -0.1), deck('turns', 'me', 6.1, -0.1), deck('emperor', 'owen', 6.0), deck('mono', 'owen', 4.4),
    deck('king', 'me', 4.1, 0.04), deck('pauper', 'owen', 2.2),
  ];
  const all = { bracket: null, mine: false, found: null };

  it('cuts the pod into the brackets its decks play in, ranked through the whole pod, each as rungs half a point apart', () => {
    const groups = rankGroups(decks, all, 'me');
    expect(groups.map((g) => [g.title, g.rows.map((r) => r.rank)])).toEqual([
      ['Bracket 5', [1]],
      ['Bracket 4', [2, 3]],
      ['Bracket 3', [4, 5, 6]],
      ['Bracket 2', [7, 8]],
      ['Bracket 1', [9]],
    ]);
    expect(groups[2].rungs.map((r) => [r.label, r.rows.map((row) => row.deck.deck_id)])).toEqual([
      ['6.5', ['goblin']],
      ['6.0', ['turns', 'emperor']],
    ]);
    expect(groups[1].rungs.map((r) => r.label)).toEqual(['8.0', '7.0']);
  });

  it('shows only real moves, and marks the viewer\'s decks', () => {
    const rows = rankGroups(decks, all, 'me').flatMap((g) => g.rows);
    expect(rows.map((r) => r.move)).toEqual([
      { up: true, text: '0.2' }, null, { up: true, text: '0.2' }, { up: false, text: '0.1' }, { up: false, text: '0.1' }, null, null, null, null,
    ]);
    expect(rows.filter((r) => r.mine).map((r) => r.deck.deck_id)).toEqual(['ninja', 'turns', 'king']);
    expect(powerMove(0.04)).toBeNull();
    expect(powerMove(null)).toBeNull();
    expect(powerMove(-0.25)).toEqual({ up: false, text: '0.3' });
  });

  it('narrows to a bracket, to Mine and to what search found, keeping pod ranks', () => {
    expect(rankGroups(decks, { ...all, bracket: 3 }, 'me').map((g) => [g.bracket, g.rows.map((r) => r.rank)])).toEqual([[3, [4, 5, 6]]]);
    expect(rankGroups(decks, { ...all, mine: true }, 'me').map((g) => [g.bracket, g.rows.map((r) => r.rank)])).toEqual([[4, [3]], [3, [5]], [2, [8]]]);
    expect(rankGroups(decks, { ...all, mine: true, bracket: 3 }, 'me').map((g) => g.rows.map((r) => r.deck.deck_id))).toEqual([['turns']]);
    expect(rankGroups(decks, { ...all, found: new Set(['wheel', 'pauper']) }, 'me').map((g) => [g.bracket, g.rows.map((r) => r.rank)])).toEqual([[4, [2]], [1, [9]]]);
    expect(rankGroups(decks, { ...all, mine: true }, null)).toEqual([]);
    expect(rankGroups(decks, { ...all, bracket: 5, mine: true }, 'me')).toEqual([]);
  });

  it('never groups a deck below its rules bracket, marks it under, and keeps the groups strongest first', () => {
    const ruled = decks.map((d) => (d.deck_id === 'mono' ? { ...d, bracket: 4 } : d.deck_id === 'zur' ? { ...d, bracket: 3 } : d));
    const groups = rankGroups(ruled, all, 'me');
    expect(groups.map((g) => [g.bracket, g.rows.map((r) => r.deck.deck_id)])).toEqual([
      [5, ['zur']], [4, ['wheel', 'ninja', 'mono']], [3, ['goblin', 'turns', 'emperor']], [2, ['king']], [1, ['pauper']],
    ]);
    const four = groups[1];
    expect(four.rows.map((r) => r.lean)).toEqual([null, null, 'under']);
    expect(four.rungs.map((r) => [r.label, r.rows.map((row) => row.deck.deck_id)])).toEqual([['8.0', ['wheel']], ['7.0', ['ninja']], ['4.0', ['mono']]]);
    // A higher power isn't pulled down to its rules bracket: it plays over it
    expect(groups[0].rows[0].lean).toBe('over');
    expect(rankGroups(ruled, { ...all, bracket: 4 }, 'me').flatMap((g) => g.rows.map((r) => r.deck.deck_id))).toEqual(['wheel', 'ninja', 'mono']);
    expect(rankBracketOf(ruled, 'mono')).toBe(4);
    expect(powerDotChart(ruled, 'me').dots.find((d) => d.deck_id === 'mono')).toMatchObject({ bracket: 4, column: dotColumn(4.4) });
    expect(rankBracket({ power: 4.4, bracket: 9 })).toBe(2);
    expect(rankLean({ power: 4.4, bracket: 4 })).toBe('under');
    expect(rankLean({ power: 4.4, bracket: 2 })).toBeNull();
    expect(rankLean({ power: 9.2, bracket: 3 })).toBe('over');
    expect(rankLean({ power: 4.4 })).toBeNull();
  });

  it('narrows to decks with a list, keeping pod ranks, and draws only their dots', () => {
    const listed = decks.map((d) => (['wheel', 'turns', 'king'].includes(d.deck_id) ? { ...d, bracket: 3 } : d));
    // King plays at 4.1 but its list is Bracket 3: grouped there, under it
    expect(rankGroups(listed, { ...all, lists: true }, 'me').map((g) => [g.bracket, g.rows.map((r) => r.rank)])).toEqual([[4, [2]], [3, [5, 8]]]);
    expect(rankGroups(listed, { ...all, lists: false }, 'me').flatMap((g) => g.rows)).toHaveLength(9);
    expect(chartDecks(listed, true).map((d) => d.deck_id)).toEqual(['wheel', 'turns', 'king']);
    expect(chartDecks(listed, false)).toHaveLength(9);
    expect(rankHasList({ bracket: 2 })).toBe(true);
    expect(rankHasList({ bracket: null })).toBe(false);
  });

  it('puts a power on the rung half a point under it', () => {
    expect([4.9, 5, 5.4, 6.5, 6.9, 2.3, 10, 1].map(rungOf)).toEqual([4.5, 5, 5, 6.5, 6.5, 2, 10, 1]);
  });

  it('lists a bracket\'s top five and how many it has until the page is narrowed', () => {
    const many = Array.from({ length: 8 }, (_, i) => deck(`d${i}`, 'you', 4.9 - i * 0.1));
    const [group] = rankGroups(many, all, 'me');
    const few = rankListRows(group, all);
    expect(few.rows.map((r) => r.rank)).toEqual([1, 2, 3, 4, 5]);
    expect(few.more).toBe(8);
    expect(RANK_FEW).toBe(5);
    expect(rankListRows(group, { ...all, bracket: 2 })).toEqual({ rows: group.rows, more: null });
    expect(rankListRows(group, { ...all, mine: true }).more).toBeNull();
    expect(rankListRows(group, { ...all, found: new Set(['d0']) }).more).toBeNull();
    const [small] = rankGroups(many.slice(0, 5), all, 'me');
    expect(rankListRows(small, all)).toEqual({ rows: small.rows, more: null });
  });

  it('finds a deck by its name, its commander or its player, whatever the case and accents', () => {
    const pod = [deck('a', 'Jess', 5, null, 'Goblin Bomb'), deck('b', 'Owen', 5, null, 'Ninja Tax'), deck('c', 'Renée', 5, null, 'Holy Fire')];
    expect(findDecks(pod, 'goblin')).toEqual(new Set(['a']));
    expect(findDecks(pod, ' OWEN ')).toEqual(new Set(['b']));
    expect(findDecks(pod, 'renee')).toEqual(new Set(['c']));
    expect(findDecks(pod, 'c commander')).toEqual(new Set(['c']));
    expect(findDecks(pod, 'zzz')).toEqual(new Set());
    expect(findDecks(pod, '  ')).toBeNull();
  });

  it('knows the bracket a deck plays in', () => {
    expect(rankBracketOf(decks, 'goblin')).toBe(3);
    expect(rankBracketOf(decks, 'gone')).toBeNull();
    expect(rankBracketOf(decks, null)).toBeNull();
  });
});

describe('the ladder', () => {
  it('fits seven tiles to a line on a phone and wraps the rest', () => {
    expect(ladderColumns(350)).toBe(7);
    expect(ladderColumns(500)).toBe(10);
    expect(ladderColumns(20)).toBe(1);
    expect(ladderTile(0, 350)).toEqual({ x: LADDER.label, line: 0 });
    expect(ladderTile(8, 350)).toEqual({ x: LADDER.label + 45, line: 1 });
    expect(rungHeight(7, 350)).toBe(40);
    expect(rungHeight(8, 350)).toBe(85);
    expect(rungHeight(0, 350)).toBe(40);
  });

  it('keeps a tile\'s card inside the ladder, its pointer over the tile', () => {
    expect(peekPlace(34, 350)).toEqual({ left: 0, pointer: 54 });
    expect(peekPlace(169, 350)).toEqual({ left: 59, pointer: 130 });
    expect(peekPlace(304, 350)).toEqual({ left: 88, pointer: 236 });
    expect(peekPlace(34, 200).left).toBe(0);
    expect(rankText(29)).toBe('#29');
  });
});

describe('powerExplainer', () => {
  const deck = power({
    power: 5.6, list: 4.0, results: 6.3, games: 8, wins: 5, expected_wins: 2.2, vs_meta: 0.35, performance: 'over',
    salt: { top: 2.8, items: [], total: 51.8, rank: 1, ranked_of: 3, pod: [] },
  });
  it('has a title and plain words for every metric', () => {
    expect(POWER_EXPLAINER_KEYS).toEqual([
      'composite', 'list', 'pod_average', 'games', 'expected', 'edge', 'verdict', 'salt', 'salt_verdict', 'combos', 'synergy', 'mana_base',
    ]);
    for (const key of POWER_EXPLAINER_KEYS) {
      const explainer = powerExplainer(key, deck);
      expect(explainer.title.length).toBeGreaterThan(0);
      expect(explainer.paragraphs.length).toBeGreaterThan(0);
    }
    expect(powerExplainer('composite', deck).title).toBe('Power');
    expect(powerExplainer('pod_average', deck).title).toBe('Pod average');
    expect(powerExplainer('games', deck).title).toBe('Games');
    expect(powerExplainer('verdict', deck).title).toBe('Overperforming');
    expect(powerExplainer('synergy', deck).title).toBe('Synergy');
    expect(powerExplainer('mana_base', deck).title).toBe('Mana base');
    expect(powerExplainer('combos', deck).title).toBe('Combos');
  });
  it("gives the owner's skill in the Games drawer", () => {
    expect(powerExplainer('games', power({ pilot: 3.5 })).deck).toMatch(/ Its owner's skill is \+3\.5\.$/);
    expect(powerExplainer('games', power({ pilot: -1.2 })).deck).toMatch(/ Its owner's skill is −1\.2\.$/);
    expect(powerExplainer('games', power({ pilot: null })).deck).not.toMatch(/skill/);
  });
  it('gives the combo odds in the Combos drawer', () => {
    const withOdds = (count: number, combo_odds: number | null) =>
      power({ components: [...power().components, { key: 'combos', count, cards: [], combo_odds }] });
    expect(powerExplainer('combos', withOdds(3, 0.183)).deck).toBe('One of its 3 combos is ready by turn 6 in 18% of games.');
    expect(powerExplainer('combos', withOdds(1, 0.04)).deck).toBe('Its combo is ready by turn 6 in 4% of games.');
    expect(powerExplainer('combos', withOdds(0, 0)).deck).toBeNull();
    expect(powerExplainer('combos', power()).deck).toBeNull();
    expect(powerExplainer('combos', power()).paragraphs.join(' ')).toContain('goldfishes');
  });
  it("ends with this deck's own numbers", () => {
    const played = { ...deck, history: { start: 4.0, games: [{ date: '2026-12-04', power: 5.6, won: true }] } };
    expect(powerExplainer('composite', played).deck).toBe('It started at 4.0, its Deck list score, and its 8 games moved it up 1.6.');
    expect(powerExplainer('games', played).deck).toBe('Its 8 games moved it up 1.6, from 4.0 to 5.6.');
    const pod = { ...played, list: null, history: { start: 5.0, games: [{ date: '2026-12-04', power: 5.0, won: false }] }, power: 5.0 };
    expect(powerExplainer('composite', pod).deck).toBe("It started at 5.0, the pod's average, and its 8 games left it where it started.");
    expect(powerExplainer('games', pod).deck).toBe('Its 8 games left it where it started, at 5.0.');
    expect(powerExplainer('pod_average', pod).deck).toBe("In this pod that's 5.0.");
    expect(powerExplainer('expected', deck).deck).toBe('This deck won 5 of 8. An average deck would have won about 2.2.');
    expect(powerExplainer('edge', deck).deck).toBe('It has won 63% of its games, where an average deck would have won 28%.');
    expect(powerExplainer('verdict', deck).deck).toBe('It has 5 wins so far, where an average deck would have about 2.2.');
    expect(powerExplainer('salt', deck).deck).toBe("At 51.8, it's the saltiest of the 3 lists in the pod.");
    expect(powerExplainer('salt', power({ salt: { top: 1, items: [], total: 20, rank: 2, ranked_of: 3, pod: [] } })).deck)
      .toBe("At 20.0, it's 2nd saltiest of the 3 lists in the pod.");
    expect(powerExplainer('salt', power({ salt: { top: 1, items: [], total: 20, rank: null, ranked_of: 0, pod: [] } })).deck)
      .toBe('Its total is 20.0.');
    expect(powerExplainer('synergy', deck).deck).toBe("This deck's spells average +12%.");
    expect(powerExplainer('mana_base', deck).deck).toBe(
      'It runs 36 lands where Karsten recommends 39, 86% of them enter untapped, and its spells have 91% of the coloured sources they need.',
    );
  });
  it('sets synergy against the median precon when there is one', () => {
    const counts = { interaction: 12, synergy: 0.153, mana_base: 6.2 };
    const p = power({ synergy: -0.02, precons: { median: 4, low: 3.7, high: 4.9, scores: [4], beats: 50, counts } });
    expect(powerExplainer('synergy', p).deck).toBe("This deck's spells average −2%, against +15% for the median precon.");
  });
  it('leaves out what a deck does not have yet', () => {
    const fresh = power({ results: null, games: 0, wins: 0, expected_wins: null, vs_meta: null, performance: null, salt: null });
    expect(powerExplainer('expected', fresh).deck).toBeNull();
    expect(powerExplainer('edge', fresh).deck).toBeNull();
    expect(powerExplainer('salt', fresh).deck).toBeNull();
    expect(powerExplainer('composite', fresh).deck).toBe('No games yet, so this is the Deck list score.');
    expect(powerExplainer('games', fresh).deck).toBe('No games yet, so nothing has moved it.');
    expect(powerExplainer('composite', power({ power: null })).deck).toBeNull();
    expect(powerExplainer('verdict', fresh).title).toBe('Against the Meta');
    expect(powerExplainer('synergy', power({ synergy: null })).deck).toBeNull();
    expect(powerExplainer('mana_base', power({ mana_base: null })).deck).toBeNull();
  });
});

describe('saltVerdict', () => {
  const pod = (...sums: number[]) => sums.map((salt, i) => ({ deck_id: `d${i}`, player_id: 'p', salt }));
  const salt = (total: number | null, sums: number[]): PowerSalt => ({ top: 1, items: [], total, rank: 1, ranked_of: sums.length, pod: pod(...sums) });
  it('is above or below the pod past one standard deviation of its lists, on par inside it', () => {
    // 51.8, 20 and 30 average 33.9 with a spread of about 13.3
    expect(saltVerdict(salt(51.8, [51.8, 30, 20]))).toBe('above');
    expect(saltVerdict(salt(20, [51.8, 30, 20]))).toBe('below');
    expect(saltVerdict(salt(30, [51.8, 30, 20]))).toBe('even');
    expect(saltVerdictText('above')).toBe('Above the pod');
    expect(saltVerdictText('below')).toBe('Below the pod');
    expect(saltVerdictText('even')).toBe('On par');
  });
  it('needs another list to compare with', () => {
    expect(saltVerdict(salt(40, [40]))).toBeNull();
    expect(saltVerdict(salt(40, []))).toBeNull();
    expect(saltVerdict(salt(null, [40, 10]))).toBeNull();
    expect(saltVerdict(null)).toBeNull();
    expect(saltVerdict(salt(40, [40, 10]))).toBe('even'); // two lists are each one spread from their average
    expect(saltVerdict(salt(25, [25, 25, 25]))).toBe('even');
  });
  it('explains itself with the pod average', () => {
    const deck = power({ salt: salt(51.8, [51.8, 30, 20]) });
    expect(powerExplainer('salt_verdict', deck).title).toBe('Above the pod');
    expect(powerExplainer('salt_verdict', deck).deck).toBe("The pod's lists average 33.9, and this one is at 51.8.");
  });
});

describe('precons', () => {
  const precons = (over: Partial<PowerPrecons> = {}): PowerPrecons => ({
    median: 4.0, low: 3.7, high: 4.9, scores: [3.3, 3.8, 4.0, 4.2, 5.5], beats: 97,
    counts: { game_changers: 0, combos: 0, fast_mana: 0, tutors: 0, interaction: 12, free_interaction: 0,
      draw_engines: 6, ramp: 8, mass_land_denial: 0, extra_turns: 0, curve: 3.5 },
    ...over,
  });

  it('places a mark on the strip as a dot would sit', () => {
    expect(stripLeft(1)).toBe(0);
    expect(stripLeft(5.5)).toBe(50);
    expect(stripLeft(12)).toBe(100);
  });

  it("says in the Deck list drawer what share of precons the list beats", () => {
    expect(powerExplainer('list', power({ list: 6.1, precons: precons() })).deck).toBe('This list scores higher than 97% of those precons.');
    expect(powerExplainer('list', power({ list: null, precons: precons({ beats: null }) })).deck).toBeNull();
    expect(powerExplainer('list', power()).deck).toBeNull();
  });
});

// The deck's Power tab: the landing, Breakdown, the trend, the rules and the tiles
function tabPower(over: Partial<DeckPower> = {}): DeckPower {
  return {
    power: 7.3, list: 6.1, results: 8.1, games: 12, wins: 5, expected_wins: 3.1, vs_meta: 0.16, performance: 'over',
    rank: 3, ranked_of: 24, pod: [], card_count: 100, average_mana_value: 2.94,
    components: [
      { key: 'combos', count: 1, cards: [], combo_odds: 0.31 },
      { key: 'fast_mana', count: 1, cards: ['Mana Vault'] },
      { key: 'tutors', count: 5, cards: ['Demonic Tutor'] },
      { key: 'interaction', count: 14, cards: ['Counterspell'] },
      { key: 'free_interaction', count: 0, cards: [] },
      { key: 'draw_engines', count: 6, cards: ['Rhystic Study'] },
      { key: 'ramp', count: 10, cards: ['Arcane Signet'] },
    ],
    synergy: 0.21, mana_base: { score: 8.4, lands: 36, recommended_lands: 37, untapped: 0.8, sources: 0.9 },
    salt: null, opponents: [], cards_hidden: false, precons: null, history: null, pilot: null,
    ...over,
  };
}

function tabBracket(over: Partial<DeckBracket> = {}): DeckBracket {
  return {
    bracket: 4, reasons: ['two_card_combos'], game_changers: ['Rhystic Study', 'Mystic Remora', 'Fierce Guardianship'],
    extra_turns: [], mass_land_denial: [], tutors: ['Demonic Tutor', 'Vampiric Tutor'],
    combos: [{ cards: ['A', 'B'], two_card: true, results: [] }],
    counts: { game_changers: 3, fast_mana_game_changers: 0, extra_turns: 0, mass_land_denial: 0, tutors: 2, combos: 1 },
    cards_hidden: false, spellbook: true, source: 'moxfield',
    ...over,
  };
}

describe('the landing', () => {
  it('runs the caret from 1 to the score between 300 and 1800 ms', () => {
    expect(powerLandFrame(0, 7.3)).toMatchObject({ run: 0, caretShown: false, value: 1, settled: false, pulse: 1, rank: 0, line: 0 });
    const mid = powerLandFrame(1050, 7.3);
    expect(mid.run).toBeCloseTo(1 - Math.pow(0.5, 3));
    expect(mid.value).toBeCloseTo(1 + 6.3 * mid.run);
    const end = powerLandFrame(POWER_LAND.settle, 7.3);
    expect(end.run).toBe(1);
    expect(end.value).toBeCloseTo(7.3);
    expect(end.settled).toBe(true);
  });
  it('pulses the lit bracket once and brings the rank and the line in', () => {
    expect(powerLandFrame(1950, 7.3).pulse).toBeCloseTo(1.25);
    expect(powerLandFrame(2100, 7.3).pulse).toBe(1);
    expect(powerLandFrame(2000, 7.3).rankRise).toBeGreaterThan(0);
    expect(powerLandFrame(2200, 7.3)).toMatchObject({ rank: 1, rankRise: 0 });
    expect(powerLandFrame(1900, 7.3).line).toBe(0);
    expect(powerLandFrame(2300, 7.3).line).toBe(1);
  });
  it('tints the segment under the running caret', () => {
    expect(landPassing(powerLandFrame(200, 7.3), 7.3)).toBeNull();
    expect(landPassing(powerLandFrame(310, 7.3), 7.3)).toBe(1);
    expect(landPassing(powerLandFrame(1790, 7.3), 7.3)).toBe(4);
    expect(landPassing(powerLandFrame(1800, 7.3), 7.3)).toBeNull();
  });
  it('brings the sum in piece by piece, each rising 8', () => {
    expect(powerLandSum(2200, 0)).toEqual({ opacity: 0, y: 8 });
    expect(powerLandSum(2310, 1)).toEqual({ opacity: 0, y: 8 });
    expect(powerLandSum(2550, 0)).toEqual({ opacity: 1, y: 0 });
    expect(powerLandSum(2400, 0).y).toBeGreaterThan(0);
    expect(BREAKDOWN_PIECES).toBe(5);
    expect(powerLandEnd()).toBe(2200 + 4 * 110 + 350);
  });
});

describe('powerBreakdown', () => {
  const games = (start: number, end: number) => ({ start, games: [{ date: '2026-12-04', power: end, won: true }] });
  it('writes the power as where it started plus what the games did', () => {
    expect(powerBreakdown(tabPower({ history: games(6.1, 7.3) }))).toEqual({
      start: '6.1', startLabel: 'Deck list', startExplain: 'list', move: '+1.2', tone: 'up', games: '12 games', power: '7.3',
    });
    expect(powerBreakdown(tabPower({ power: 6.1, list: 7.2, games: 8, history: games(7.2, 6.1) }))).toMatchObject({
      start: '7.2', move: '−1.1', tone: 'down', games: '8 games', power: '6.1',
    });
    expect(powerBreakdown(tabPower({ power: 4.4, games: 1, history: games(4.4, 4.4) }))).toMatchObject({ move: '0.0', tone: null, games: '1 game' });
  });
  it('starts a deck without a list from the pod average, and adds 0.0 without games', () => {
    expect(powerBreakdown(tabPower({ power: 6.3, list: null, games: 9, history: games(5.0, 6.3) }))).toMatchObject({
      start: '5.0', startLabel: 'Pod average', startExplain: 'pod_average', move: '+1.3',
    });
    expect(powerBreakdown(tabPower({ power: 4.1, list: 4.1, games: 0, history: null }))).toMatchObject({
      start: '4.1', move: '0.0', tone: null, games: 'No games', power: '4.1',
    });
    expect(powerBreakdown(tabPower({ power: null }))).toBeNull();
  });
  it('always adds up as shown, the clamp at 10 included', () => {
    for (const [start, end] of [[6.05, 7.25], [9.6, 10], [1.3, 1], [5.15, 5.25], [0.1 + 0.2, 7.7]]) {
      const shown = (v: number) => Math.round(v * 10) / 10;
      const sum = powerBreakdown(tabPower({ power: shown(end), history: games(shown(start), shown(end)) }))!;
      const move = Number(sum.move.replace('−', '-'));
      expect(Math.round((Number(sum.start) + move) * 10)).toBe(Math.round(Number(sum.power) * 10));
    }
  });
});

describe('powerTrend', () => {
  const history = {
    start: 6.1,
    games: [6.0, 6.6, 6.5, 6.9, 7.3, 7.1, 6.9, 7.2, 7.0, 7.4, 7.2, 7.3].map((p, i) => ({
      date: `2026-${String(9 + Math.floor(i / 4)).padStart(2, '0')}-${String(4 + i).padStart(2, '0')}`, power: p, won: i % 2 === 1,
    })),
  };
  it('starts where it started and ends at the power, wins and losses between', () => {
    const trend = powerTrend(history)!;
    expect(trend.points).toHaveLength(13);
    expect(trend.points[0]).toMatchObject({ x: 0, power: 6.1, kind: 'start' });
    expect(trend.points[12]).toMatchObject({ x: 1, power: 7.3, kind: 'last' });
    expect(trend.points[1].kind).toBe('loss');
    expect(trend.points[2].kind).toBe('win');
  });
  it('draws whole-number lines just past the lowest and highest points, the bracket edges stronger', () => {
    const trend = powerTrend(history)!;
    expect(trend.lines.map((l) => [l.value, l.y, l.edge])).toEqual([[5, 0, true], [6, 1 / 3, false], [7, 2 / 3, true], [8, 1, false]]);
    expect(trend.points[0].y).toBeCloseTo((6.1 - 5) / 3);
    expect(trend.startBelow).toBe(false);
    const below = powerTrend({ start: 7.2, games: [6.9, 6.6, 6.1].map((power) => ({ date: '2026-11-06', power, won: false })) })!;
    expect(below.lines.map((l) => l.value)).toEqual([5, 6, 7, 8]);
    expect(below.startBelow).toBe(true);
  });
  it('keeps the lines inside 1 to 10', () => {
    expect(powerTrend({ start: 1.0, games: [{ date: '2026-01-01', power: 1.1, won: false }] })!.lines.map((l) => l.value)).toEqual([1, 2]);
    expect(powerTrend({ start: 9.9, games: [{ date: '2026-01-01', power: 10, won: true }] })!.lines.map((l) => l.value)).toEqual([9, 10]);
  });
  it('writes up to four dates, the first and last games included', () => {
    const trend = powerTrend(history)!;
    expect(trend.dates.map((d) => d.text)).toEqual(['Sep 4', 'Oct 8', 'Oct 11', 'Nov 15']);
    expect(trend.dates[0].x).toBeCloseTo(1 / 12);
    expect(trend.dates[3].x).toBe(1);
    expect(powerTrend({ start: 5, games: [{ date: '2026-12-04', power: 5.2, won: true }] })!.dates).toEqual([{ x: 1, text: 'Dec 4' }]);
    expect(powerTrend(null)).toBeNull();
  });
});

describe('powerRuleRows', () => {
  it('gives the five lines the rules look at, with the combo odds and the gem', () => {
    const rows = powerRuleRows(tabPower(), tabBracket());
    expect(rows.map((r) => [r.title, r.count, r.marked])).toEqual([
      ['Game Changers', 3, false], ['Combos', 1, true], ['Tutors', 2, false], ['Mass land denial', 0, false], ['Extra turns', 0, false],
    ]);
    expect(rows[1]).toMatchObject({ odds: '31% by turn 6', groups: [['A', 'B']], explain: 'combos' });
    expect(rows[2].groups).toEqual([['Demonic Tutor', 'Vampiric Tutor']]);
    expect(rows[0].odds).toBeNull();
  });
  it('keeps counts for a hidden list and gives nothing without a bracket', () => {
    const hidden = powerRuleRows(tabPower(), tabBracket({ game_changers: [], tutors: [], combos: [], cards_hidden: true }));
    expect(hidden.map((r) => [r.count, r.groups.length])).toEqual([[3, 0], [1, 0], [2, 0], [0, 0], [0, 0]]);
    expect(powerRuleRows(tabPower(), null)).toEqual([]);
  });
  it('adds Fast mana Game Changers under Game Changers only when the list has some, with the gem when they set it', () => {
    const fast = tabBracket({
      reasons: ['fast_mana_game_changers'], game_changers: ['Mana Vault', 'Rhystic Study'], fast_mana_game_changers: ['Mana Vault'],
      counts: { game_changers: 2, fast_mana_game_changers: 1, extra_turns: 0, mass_land_denial: 0, tutors: 2, combos: 1 },
    });
    const rows = powerRuleRows(tabPower(), fast);
    expect(rows.slice(0, 2).map((r) => [r.title, r.count, r.marked, r.groups])).toEqual([
      ['Game Changers', 2, false, [['Mana Vault', 'Rhystic Study']]], ['Fast mana Game Changers', 1, true, [['Mana Vault']]],
    ]);
    expect(powerRuleRows(tabPower(), tabBracket()).some((r) => r.key === 'fast_mana_game_changers')).toBe(false);
  });
});

describe('powerTiles', () => {
  it('gives the eight figures of Construction in order', () => {
    const tiles = powerTiles(tabPower());
    expect(tiles.map((t) => [t.title, t.value])).toEqual([
      ['Ramp', '10'], ['Card draw', '6'], ['Interaction', '14'], ['Free interaction', '0'], ['Fast mana', '1'],
      ['Avg mana value', '2.9'], ['Mana base', '8.4'], ['Synergy', '+21%'],
    ]);
    expect(tiles.find((t) => t.key === 'free_interaction')!.zero).toBe(true);
    expect(tiles.find((t) => t.key === 'ramp')!.cards).toEqual(['Arcane Signet']);
    expect(tiles.find((t) => t.key === 'mana_base')).toMatchObject({ meter: 8, explain: 'mana_base' });
    expect(tiles.find((t) => t.key === 'synergy')).toMatchObject({ meter: null, explain: 'synergy' });
    expect(tiles.find((t) => t.key === 'curve')).toMatchObject({ explain: null, cards: [] });
  });
});

describe('salt and against', () => {
  const salt: PowerSalt = {
    top: 2.9, total: 41.6, rank: 2, ranked_of: 3,
    items: [{ kind: 'card', cards: ['Rhystic Study'], salt: 2.9 }, { kind: 'combo', cards: ['A', 'B'], salt: 2.4 }],
    pod: [{ deck_id: 'x', player_id: 'p', salt: 52 }, { deck_id: 'me', player_id: 'p', salt: 41.6 }, { deck_id: 'y', player_id: 'q', salt: 18 }],
  };
  it('puts the pod\'s Salt Sums on the line, this deck last', () => {
    const dots = saltDots(salt, 'me');
    expect(dots.map((d) => d.me)).toEqual([false, false, true]);
    expect(dots[2].left).toBeCloseTo((41.6 / 60) * 100);
    expect(saltDots({ ...salt, total: null }, 'me')).toEqual([]);
  });
  it('draws a combo as its first card with both names', () => {
    expect(saltCard(salt.items[1])).toEqual({ key: 'combo-A + B', card: 'A', title: 'A + B', salt: '2.4' });
  });
  it('colours the salt verdict', () => {
    expect(saltVerdictTone('above')).toBe('under');
    expect(saltVerdictTone('below')).toBe('over');
    expect(saltVerdictTone(null)).toBeNull();
  });
});
