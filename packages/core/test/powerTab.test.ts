import { describe, expect, it } from 'vitest';
import {
  LIST_WORTH_GAMES,
  POWER_LAND,
  bandDots,
  bandLine,
  bandSegments,
  landPassing,
  madeOf,
  madeOfPieces,
  playsLike,
  powerLandDot,
  powerLandEnd,
  powerLandFrame,
  powerLandMade,
  powerLeft,
  powerRuleRows,
  powerTiles,
  powerTrend,
  saltCard,
  saltDots,
  saltVerdictTone,
  type DeckBracket,
  type DeckPower,
  type PowerSalt,
} from '../src';

function power(over: Partial<DeckPower> = {}): DeckPower {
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
    salt: null, opponents: [], cards_hidden: false, precons: null, history: null,
    ...over,
  };
}

function bracket(over: Partial<DeckBracket> = {}): DeckBracket {
  return {
    bracket: 4, reasons: ['two_card_combos'], game_changers: ['Rhystic Study', 'Mystic Remora', 'Fierce Guardianship'],
    extra_turns: [], mass_land_denial: [], tutors: ['Demonic Tutor', 'Vampiric Tutor'],
    combos: [{ cards: ['A', 'B'], two_card: true, results: [] }],
    counts: { game_changers: 3, extra_turns: 0, mass_land_denial: 0, tutors: 2, combos: 1 },
    cards_hidden: false, spellbook: true, source: 'moxfield',
    ...over,
  };
}

describe('the band', () => {
  it('puts 1 to 10 along the track and each power in its bracket', () => {
    expect(powerLeft(1)).toBe(0);
    expect(powerLeft(10)).toBe(100);
    expect(powerLeft(5.5)).toBeCloseTo(50);
    expect([1, 2.9, 3, 4.99, 5, 6.1, 7, 8.9, 9, 10].map(playsLike)).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
  });
  it('lights the rules bracket and keeps the number clear of the needle', () => {
    const segments = bandSegments(4, 7.3);
    expect(segments.map((s) => s.state)).toEqual(['below', 'below', 'below', 'lit', 'above']);
    expect(segments.map((s) => s.share)).toEqual([2, 2, 2, 2, 1]);
    expect(segments[3].numberAt).toBe('end');
    expect(bandSegments(4, 8.4)[3].numberAt).toBe('start');
    expect(bandSegments(4, 6.1).map((s) => s.numberAt)).toEqual(['center', 'center', 'start', 'center', 'center']);
    expect(bandSegments(null, 6.3).every((s) => s.state === 'above')).toBe(true);
    expect(segments[0].left).toBe(0);
    expect(segments[4].right).toBe(100);
  });
  it('leaves this deck out of the dots, lowest first, the viewer\'s marked', () => {
    const dots = bandDots([
      { deck_id: 'mine', player_id: 'me', power: 4.1 },
      { deck_id: 'this', player_id: 'me', power: 7.3 },
      { deck_id: 'theirs', player_id: 'you', power: 9 },
    ], 'this', 'me');
    expect(dots.map((d) => [d.key, d.mine])).toEqual([['mine', true], ['theirs', false]]);
  });
  it('says Bracket N, and plays like M only when the power sits in another band', () => {
    expect(bandLine(7.3, 4)).toEqual({ bracket: 4, name: 'Optimized', playsLike: null });
    expect(bandLine(6.1, 4)).toEqual({ bracket: 4, name: 'Optimized', playsLike: 3 });
    expect(bandLine(6.3, null)).toEqual({ bracket: null, name: '', playsLike: null });
  });
});

describe('the landing', () => {
  it('runs the needle from 1 to the score between 300 and 1800 ms', () => {
    expect(powerLandFrame(0, 7.3)).toMatchObject({ run: 0, needleShown: false, value: 1, settled: false, pulse: 1, rank: 0, line: 0 });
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
  it('tints the segment under the running needle', () => {
    expect(landPassing(powerLandFrame(200, 7.3), 7.3)).toBeNull();
    expect(landPassing(powerLandFrame(310, 7.3), 7.3)).toBe(1);
    expect(landPassing(powerLandFrame(1790, 7.3), 7.3)).toBe(4);
    expect(landPassing(powerLandFrame(1800, 7.3), 7.3)).toBeNull();
  });
  it('fades the dots and Made of in one by one', () => {
    expect(powerLandDot(100, 0)).toBe(0);
    expect(powerLandDot(400, 0)).toBe(1);
    expect(powerLandDot(400, 4)).toBeLessThan(1);
    expect(powerLandMade(2200, 0)).toBe(0);
    expect(powerLandMade(2620, 1)).toBe(1);
    expect(powerLandEnd(0, 0)).toBe(2300);
    expect(powerLandEnd(10, 7)).toBe(2200 + 6 * 70 + 350);
  });
});

describe('madeOf', () => {
  it('pins the list and the pilot, the power between, and weighs the list as 8 games', () => {
    const made = madeOf(power())!;
    expect(made.left).toBeCloseTo(powerLeft(7.3));
    expect(made.pins.map((p) => [p.key, p.value, p.anchor])).toEqual([['list', 6.1, 'center'], ['pilot', 8.1, 'center']]);
    expect(made.span).toEqual({ left: powerLeft(6.1), width: powerLeft(8.1) - powerLeft(6.1) });
    expect(LIST_WORTH_GAMES).toBe(8);
    expect(madeOfPieces(made)).toBe(1 + 2 + 2 + 1 + 2);
    expect(made.shares).toEqual([
      { key: 'list', label: 'Deck list', percent: 40 },
      { key: 'games', label: '12 games', percent: 60 },
    ]);
  });
  it('puts the lower one on the left and pushes close labels apart', () => {
    const below = madeOf(power({ power: 6.1, list: 7.2, results: 5.3, games: 8 }))!;
    expect(below.pins.map((p) => [p.key, p.side])).toEqual([['list', 'right'], ['pilot', 'left']]);
    expect(below.shares.map((s) => s.percent)).toEqual([50, 50]);
    const close = madeOf(power({ list: 6.1, results: 6.4 }))!;
    expect(close.pins.map((p) => p.anchor)).toEqual(['end', 'start']);
  });
  it('gives the games alone without a list, and the list alone without games', () => {
    const nolist = madeOf(power({ power: 6.3, list: null, results: 6.3, games: 9 }))!;
    expect(nolist.pins.find((p) => p.key === 'list')).toMatchObject({ value: null, left: null, side: 'right', anchor: 'end' });
    expect(nolist.span).toBeNull();
    expect(madeOfPieces(nolist)).toBe(2 + 1 + 1 + 1);
    expect(nolist.shares).toEqual([{ key: 'games', label: '9 games', percent: 100 }]);
    const fresh = madeOf(power({ power: 4.1, list: 4.1, results: null, games: 0 }))!;
    expect(fresh.pins.find((p) => p.key === 'pilot')).toMatchObject({ value: null, side: 'right' });
    expect(fresh.shares).toEqual([{ key: 'list', label: 'Deck list', percent: 100 }]);
    expect(madeOf(power({ power: null }))).toBeNull();
  });
});

describe('powerTrend', () => {
  const history = {
    start: 6.1,
    games: [6.0, 6.6, 6.5, 6.9, 7.3, 7.1, 6.9, 7.2, 7.0, 7.4, 7.2, 7.3].map((p, i) => ({
      date: `2026-${String(9 + Math.floor(i / 4)).padStart(2, '0')}-${String(4 + i).padStart(2, '0')}`, power: p, won: i % 2 === 1,
    })),
  };
  it('starts at the list score and ends at the power, wins and losses between', () => {
    const trend = powerTrend(history, 4)!;
    expect(trend.points).toHaveLength(13);
    expect(trend.points[0]).toMatchObject({ x: 0, power: 6.1, kind: 'start' });
    expect(trend.points[12]).toMatchObject({ x: 1, power: 7.3, kind: 'last' });
    expect(trend.points[1].kind).toBe('loss');
    expect(trend.points[2].kind).toBe('win');
  });
  it('spans the brackets the line passes through, the rules one lit', () => {
    const trend = powerTrend(history, 4)!;
    expect(trend.bands.map((b) => [b.bracket, b.from, b.to, b.lit])).toEqual([[3, 0, 0.5, false], [4, 0.5, 1, true]]);
    expect(trend.points[0].y).toBeCloseTo((6.1 - 5) / 4);
  });
  it('takes the neighbouring bracket when the line stays in one', () => {
    const low = powerTrend({ start: 5.2, games: [{ date: '2026-01-01', power: 5.4, won: false }] }, 3)!;
    expect(low.bands.map((b) => b.bracket)).toEqual([2, 3]);
    const high = powerTrend({ start: 6.6, games: [{ date: '2026-01-01', power: 6.8, won: true }] }, 3)!;
    expect(high.bands.map((b) => b.bracket)).toEqual([3, 4]);
    const top = powerTrend({ start: 9.6, games: [{ date: '2026-01-01', power: 9.8, won: true }] }, 5)!;
    expect(top.bands.map((b) => b.bracket)).toEqual([4, 5]);
  });
  it('writes up to four dates, the first and last games included', () => {
    const trend = powerTrend(history, 4)!;
    expect(trend.dates.map((d) => d.text)).toEqual(['Sep 4', 'Oct 8', 'Oct 11', 'Nov 15']);
    expect(trend.dates[0].x).toBeCloseTo(1 / 12);
    expect(trend.dates[3].x).toBe(1);
    expect(powerTrend({ start: 5, games: [{ date: '2026-12-04', power: 5.2, won: true }] }, null)!.dates).toEqual([{ x: 1, text: 'Dec 4' }]);
    expect(powerTrend(null, 4)).toBeNull();
  });
});

describe('powerRuleRows', () => {
  it('gives the five lines the rules look at, with the combo odds and the gem', () => {
    const rows = powerRuleRows(power(), bracket());
    expect(rows.map((r) => [r.title, r.count, r.marked])).toEqual([
      ['Game Changers', 3, false], ['Combos', 1, true], ['Tutors', 2, false], ['Mass land denial', 0, false], ['Extra turns', 0, false],
    ]);
    expect(rows[1]).toMatchObject({ odds: '31% by turn 6', groups: [['A', 'B']], explain: 'combos' });
    expect(rows[2].groups).toEqual([['Demonic Tutor', 'Vampiric Tutor']]);
    expect(rows[0].odds).toBeNull();
  });
  it('keeps counts for a hidden list and gives nothing without a bracket', () => {
    const hidden = powerRuleRows(power(), bracket({ game_changers: [], tutors: [], combos: [], cards_hidden: true }));
    expect(hidden.map((r) => [r.count, r.groups.length])).toEqual([[3, 0], [1, 0], [2, 0], [0, 0], [0, 0]]);
    expect(powerRuleRows(power(), null)).toEqual([]);
  });
});

describe('powerTiles', () => {
  it('gives the eight figures of Construction in order', () => {
    const tiles = powerTiles(power());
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
