import { describe, expect, it } from 'vitest';
import {
  DECK_TABS,
  POWER_LIST_TITLES,
  deckTabs,
  filterRankings,
  opponentRecord,
  powerFill,
  powerFilters,
  powerListRows,
  powerRank,
  powerText,
  metaText,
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
  preconDivider,
  stripLeft,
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
    salt: null, opponents: [], cards_hidden: false, precons: null, history: null,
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
  it('writes a record with an en dash', () => {
    expect(opponentRecord({ deck_id: 'x', deck_name: 'X', player_name: 'P', commander_image_url: null, games: 9, wins: 4, their_wins: 3, results: [] }))
      .toBe('4–3');
  });
  it('shows one decimal or a dash', () => {
    expect(powerText(6)).toBe('6.0');
    expect(powerText(6.44)).toBe('6.4');
    expect(powerText(null)).toBe('–');
  });
  it('gives Against the Meta the record with its rate, expected wins and edge', () => {
    expect(powerFigures(power({ games: 17, wins: 6, expected_wins: 4.5, vs_meta: 0.088 }))).toEqual([
      { key: 'record', label: 'Record', value: '6–11', after: '35%' },
      { key: 'expected', label: 'Expected wins', value: '4.5' },
      { key: 'meta', label: 'Edge', value: '+9%' },
    ]);
    expect(powerFigures(power({ games: 0, wins: 0, expected_wins: null, vs_meta: null })).map((f) => [f.value, f.after])).toEqual([
      ['0–0', undefined],
      ['–', undefined],
      ['–', undefined],
    ]);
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
    deck_id: id, deck_name: id, commander: id, commander_image_url: null, player_id: player, player_name: player, power, bracket: b,
  });
  const decks = [deck('a', 'me', 9, 4), deck('b', 'you', 8, 3), deck('c', 'me', 7, null), deck('d', 'you', 6, 3)];
  it('offers All decks, Mine and one chip per bracket, ascending', () => {
    expect(powerFilters(decks)).toEqual([
      { value: 'all', label: 'All decks' },
      { value: 'mine', label: 'Mine' },
      { value: 'b3', label: 'B3' },
      { value: 'b4', label: 'B4' },
    ]);
  });
  it('keeps pod ranks when filtered', () => {
    expect(filterRankings(decks, 'mine', 'me').map(({ deck, rank }) => [deck.deck_id, rank])).toEqual([['a', 1], ['c', 3]]);
    expect(filterRankings(decks, 'b3', 'me').map(({ rank }) => rank)).toEqual([2, 4]);
    expect(filterRankings(decks, 'all', null).map(({ rank }) => rank)).toEqual([1, 2, 3, 4]);
    expect(filterRankings(decks, 'mine', null)).toEqual([]);
  });
});

describe('powerExplainer', () => {
  const deck = power({
    power: 5.6, list: 4.0, results: 6.3, games: 8, wins: 5, expected_wins: 2.2, vs_meta: 0.35, performance: 'over',
    salt: { top: 2.8, items: [], total: 51.8, rank: 1, ranked_of: 3, pod: [] },
  });
  it('has a title and plain words for every metric', () => {
    expect(POWER_EXPLAINER_KEYS).toEqual([
      'composite', 'list', 'pilot', 'expected', 'edge', 'verdict', 'salt', 'salt_verdict', 'combos', 'synergy', 'mana_base',
    ]);
    for (const key of POWER_EXPLAINER_KEYS) {
      const explainer = powerExplainer(key, deck);
      expect(explainer.title.length).toBeGreaterThan(0);
      expect(explainer.paragraphs.length).toBeGreaterThan(0);
    }
    expect(powerExplainer('composite', deck).title).toBe('Power');
    expect(powerExplainer('pilot', deck).title).toBe('Pilot Score');
    expect(powerExplainer('verdict', deck).title).toBe('Overperforming');
    expect(powerExplainer('synergy', deck).title).toBe('Synergy');
    expect(powerExplainer('mana_base', deck).title).toBe('Mana base');
    expect(powerExplainer('combos', deck).title).toBe('Combos');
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
    expect(powerExplainer('composite', deck).deck).toBe('This deck has a 4.0 list and a 6.3 Pilot Score over 8 games.');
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
    expect(powerExplainer('composite', power({ list: null })).deck).toBe('No list is linked, so this equals the Pilot Score.');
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

  it('places the rankings divider before the first deck under the precon median', () => {
    const rows = [6.2, 5.0, 4.0, 3.1].map((p, i) => ({ deck: { power: p } as PowerRankedDeck, rank: i + 1 }));
    expect(preconDivider(rows, { median: 4.0, low: 3.7, high: 4.9 })).toBe(3);
    expect(preconDivider(rows, { median: 7.0, low: 3.7, high: 4.9 })).toBe(0);
    expect(preconDivider(rows, { median: 2.0, low: 1.7, high: 2.9 })).toBe(4);
    expect(preconDivider(rows, null)).toBe(-1);
    expect(preconDivider([], { median: 4.0, low: 3.7, high: 4.9 })).toBe(-1);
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
