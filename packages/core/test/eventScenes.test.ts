import { describe, expect, it } from 'vitest';

import {
  easeInOutCubic,
  SCENE_CARD_HEIGHT,
  SCENE_CARD_WIDTH,
  SCENE_CHAMP_LENGTH,
  sceneBiggestClimber,
  sceneBoardLayout,
  sceneChampFrame,
  sceneChampionPlan,
  sceneChampLayout,
  sceneDealLayout,
  sceneDealOrder,
  sceneDealPlan,
  sceneDealTimes,
  sceneDeckFallback,
  sceneDeckOf,
  sceneOpenFrame,
  sceneOpenTimes,
  sceneReseedFrame,
  sceneReseedTimes,
  sceneStage,
  sceneStandingsPlan,
  sceneSubline,
  tvStageFit,
  type SceneDeal,
  type SceneEventLike,
  type SceneSeat,
} from '../src';

/** Pods of four (the last one short), seated in order */
function dealOf(sizes: number[]): SceneDeal {
  const seats: SceneSeat[] = [];
  sizes.forEach((size, pod) => {
    for (let seat = 0; seat < size; seat += 1) seats.push({ pod, seat });
  });
  return { seats, order: sceneDealOrder(seats, sizes.length), podSizes: sizes };
}

const tv = sceneStage('tv');
const phone = sceneStage('phone', 390, 844);
const sideways = sceneStage('phone', 568, 320);

describe('easeInOutCubic', () => {
  it('runs 0 to 1 through the middle, clamped', () => {
    expect(easeInOutCubic(-1)).toBe(0);
    expect(easeInOutCubic(0.5)).toBe(0.5);
    expect(easeInOutCubic(0.25)).toBeCloseTo(0.0625);
    expect(easeInOutCubic(2)).toBe(1);
  });
});

describe('sceneStage', () => {
  it('draws a TV on 1280 by 720 whatever the screen, and fits it', () => {
    expect(sceneStage('tv', 1920, 1080)).toMatchObject({ width: 1280, height: 720 });
    expect(tvStageFit(1920, 1080)).toBe(1.5);
    expect(tvStageFit(1280, 1000)).toBe(1);
  });
});

describe('sceneDealLayout', () => {
  it("puts eight players on the TV where the design does: two pods side by side", () => {
    const layout = sceneDealLayout(tv, [4, 4], 'Winter Cup', 3);
    expect(layout.cardScale).toBe(1);
    expect(layout.pods.map((pod) => pod.box)).toEqual([
      { x: 92, y: 292, w: 512, h: 250 },
      { x: 676, y: 292, w: 512, h: 250 },
    ]);
    expect(layout.pods[0].label).toEqual({ x: 114, y: 262 });
    // The seats are centred in the panel, 120 apart
    expect(layout.pods[0].seats.map((seat) => seat.x)).toEqual([168, 288, 408, 528]);
    expect(layout.pods[0].seats[0].y).toBe(417);
    expect(layout.stack).toEqual({ x: 640, y: 390 });
    expect(layout.go).toBeNull();
  });

  it("puts eight players on the organiser's phone where the design does: two pods, one over the other", () => {
    const layout = sceneDealLayout(phone, [4, 4], 'Winter Cup', 3);
    expect(layout.cardScale).toBeCloseTo(0.6);
    expect(layout.pods[0].box.x).toBeCloseTo(20, 0);
    expect(layout.pods[0].box.y).toBeCloseTo(226, 0);
    expect(layout.pods[0].box.h).toBeCloseTo(128, 0);
    expect(layout.pods[1].box.y).toBeCloseTo(404, 0);
    expect(layout.go).toEqual({ x: 20, y: 746, w: 350, h: 54 });
    expect(layout.stack.y).toBeCloseTo(681, 0);
    expect(layout.head.small).toMatchObject({ x: 20, y: 104, size: 30 });
    expect(layout.head.big).toMatchObject({ x: 195, y: 300, size: 40 });
  });

  const fits = (stage: ReturnType<typeof sceneStage>, sizes: number[]) => {
    const layout = sceneDealLayout(stage, sizes, 'An event', 4);
    for (const pod of layout.pods) {
      expect(pod.box.x).toBeGreaterThanOrEqual(0);
      expect(pod.box.x + pod.box.w).toBeLessThanOrEqual(stage.width + 0.01);
      expect(pod.label.y).toBeGreaterThan(layout.head.small.y);
      const floor = layout.go ? layout.go.y : stage.height;
      expect(pod.box.y + pod.box.h).toBeLessThanOrEqual(floor + 0.01);
      for (const seat of pod.seats) {
        expect(seat.x - (SCENE_CARD_WIDTH * layout.cardScale) / 2).toBeGreaterThanOrEqual(pod.box.x - 0.01);
        expect(seat.x + (SCENE_CARD_WIDTH * layout.cardScale) / 2).toBeLessThanOrEqual(pod.box.x + pod.box.w + 0.01);
      }
    }
    // No two panels overlap
    layout.pods.forEach((a, i) =>
      layout.pods.slice(i + 1).forEach((b) => {
        const apart = a.box.x + a.box.w <= b.box.x + 0.01 || b.box.x + b.box.w <= a.box.x + 0.01 || a.box.y + a.box.h <= b.box.y + 0.01 || b.box.y + b.box.h <= a.box.y + 0.01;
        expect(apart).toBe(true);
      }),
    );
    return layout;
  };

  it.each([
    ['4 players', [4]],
    ['9 players', [4, 4, 1]],
    ['12 players', [4, 4, 4]],
    ['16 players', [4, 4, 4, 4]],
    ['24 players', [4, 4, 4, 4, 4, 4]],
    ['a 12-player draft', [2, 2, 2, 2, 2, 2]],
    ['a 16-player draft', [2, 2, 2, 2, 2, 2, 2, 2]],
  ])('fits %s on a TV, a phone and a phone on its side', (_, sizes) => {
    fits(tv, sizes);
    fits(phone, sizes);
    fits(sideways, sizes);
    fits(sceneStage('phone', 390, 844, 47, 34), sizes);
  });

  it('centres a short pod in a panel as wide as the others', () => {
    const layout = sceneDealLayout(tv, [4, 4, 1], 'Cup', 3);
    const last = layout.pods[2];
    expect(last.box.w).toBe(layout.pods[0].box.w);
    expect(last.seats[0].x).toBeCloseTo(last.box.x + last.box.w / 2);
  });

  it("shrinks a long name to fit, and keeps a short one at the design's size", () => {
    const long = sceneDealLayout(tv, [4], 'The Grand Commander Championship of the Winter Season', 3);
    expect(long.head.big.size).toBeLessThan(104);
    expect(long.head.big.size * 0.53 * 52).toBeLessThanOrEqual(long.head.big.maxWidth + 1);
    expect(long.head.small.size).toBeLessThan(40);
    expect(sceneDealLayout(tv, [4], 'Cup', 3).head.big.size).toBe(104);
  });
});

describe('sceneDealOrder', () => {
  it('deals one card to each pod in turn', () => {
    expect(dealOf([4, 4]).order).toEqual([0, 4, 1, 5, 2, 6, 3, 7]);
  });

  it('skips the seats a short pod does not have', () => {
    expect(dealOf([4, 4, 1]).order).toEqual([0, 4, 8, 1, 5, 2, 6, 3, 7]);
  });
});

describe('the timelines', () => {
  it("keep the design's beats for eight players", () => {
    const deal = dealOf([4, 4]);
    const open = sceneOpenTimes(deal);
    expect(open.deal.deal).toBe(3900);
    expect(open.deal.end).toBe(7550);
    expect(open.length).toBe(10200);
    expect(open.go).toBe(9300);
    const reseed = sceneReseedTimes(deal);
    expect(reseed.deal.end).toBe(9600);
    expect(reseed.length).toBe(10600);
  });

  it('deal a big event faster, so it takes no longer', () => {
    const eight = sceneDealTimes(dealOf([4, 4]), 0, true);
    const sixteen = sceneDealTimes(dealOf([4, 4, 4, 4]), 0, true);
    expect(sixteen.dealStep).toBe(115);
    expect(sixteen.turn).toBe(eight.turn);
    expect(sceneDealTimes(dealOf([2, 2, 2, 2, 2, 2, 2, 2]), 0, true).podStep).toBeLessThan(260);
  });
});

describe('sceneOpenFrame', () => {
  const deal = dealOf([4, 4]);
  const layout = sceneDealLayout(tv, [4, 4], 'Winter Cup', 3);

  it('starts with the name big in the middle and the stack face down below the stage', () => {
    const frame = sceneOpenFrame(0, deal, layout);
    expect(frame.head).toMatchObject({ x: 640, y: 250, size: 104, shift: -0.5, nameOpacity: 0 });
    expect(frame.cards.every((card) => card.flip === 180 && card.opacity === 0)).toBe(true);
    expect(frame.cards[0].y).toBeGreaterThan(layout.stack.y + 400);
    expect(frame.pods.every((pod) => pod.opacity === 0)).toBe(true);
    expect(frame.dots.opacity).toBe(0);
  });

  it('settles the name into the corner as the cards arrive', () => {
    const frame = sceneOpenFrame(2300, deal, layout);
    expect(frame.head).toMatchObject({ x: 64, y: 44, size: 40, shift: 0, nameOpacity: 1, subOpacity: 0, ruleOpacity: 0 });
    expect(frame.cards.every((card) => card.flip === 180)).toBe(true);
  });

  it('ends with every card face up and square in its seat, and the round dots in', () => {
    const frame = sceneOpenFrame(sceneOpenTimes(deal).length, deal, layout);
    deal.seats.forEach((seated, index) => {
      const card = frame.cards[index];
      const seat = layout.pods[seated.pod].seats[seated.seat];
      expect(card).toMatchObject({ flip: 0, rotate: 0, opacity: 1 });
      expect(card.x).toBeCloseTo(seat.x);
      expect(card.y).toBeCloseTo(seat.y);
      expect(card.scale).toBeCloseTo(layout.cardScale);
    });
    expect(frame.dots).toMatchObject({ opacity: 1, y: 0, done: 0, current: 1, label: 'Round 1' });
    expect(frame.go.opacity).toBe(1);
    expect(frame.pods.every((pod) => pod.opacity === 1 && pod.y === 0)).toBe(true);
  });

  it('turns them over pod by pod', () => {
    const times = sceneOpenTimes(deal).deal;
    const frame = sceneOpenFrame(times.turn + times.podStep, deal, layout);
    expect(frame.cards[0].flip).toBeLessThan(180);
    expect(frame.cards[4].flip).toBe(180);
  });

  it('with reduced motion, fades the cards in face up where they sit', () => {
    const times = sceneOpenTimes(deal).deal;
    const early = sceneOpenFrame(1000, deal, layout, true);
    expect(early.cards.every((card) => card.opacity === 0)).toBe(true);
    const mid = sceneOpenFrame(times.turn + 210, deal, layout, true);
    const seat = layout.pods[0].seats[0];
    expect(mid.cards[0]).toMatchObject({ x: seat.x, y: seat.y, rotate: 0, flip: 0 });
    expect(mid.cards[0].opacity).toBeCloseTo(0.5);
    expect(mid.head).toMatchObject({ x: 64, y: 44, nameY: 0 });
    expect(mid.pods[0].y).toBe(0);
  });
});

describe('sceneBiggestClimber', () => {
  it('is whoever went up the most places', () => {
    expect(sceneBiggestClimber(['a', 'b', 'c', 'd'], ['a', 'd', 'b', 'c'])).toBe('d');
  });

  it('is the higher placed of two who climbed as far, and nobody when nobody climbed', () => {
    expect(sceneBiggestClimber(['a', 'b', 'c', 'd'], ['c', 'd', 'a', 'b'])).toBe('c');
    expect(sceneBiggestClimber(['a', 'b'], ['a', 'b'])).toBeNull();
  });
});

const standings = (points: Record<string, number[]>) =>
  Object.entries(points).map(([id, rounds]) => ({
    player_id: id,
    player_name: id.toUpperCase(),
    total_points: rounds.reduce((sum, value) => sum + value, 0),
    wins: rounds.filter((value) => value === 4).length,
    round_points: rounds,
  }));

describe('sceneStandingsPlan', () => {
  it('moves the standings from before the round to after it, and finds the biggest climber', () => {
    const plan = sceneStandingsPlan({ event_type: 'tournament', standings: standings({ a: [4, 0], b: [3, 1], c: [1, 4], d: [2, 2] }) }, 2);
    const byId = Object.fromEntries(plan.rows.map((row) => [row.player_id, row]));
    expect(byId.a).toMatchObject({ before: 0, after: 1, from: 4, to: 4 });
    expect(byId.c).toMatchObject({ before: 3, after: 0, from: 1, to: 5, toScore: '5' });
    expect(plan.rows[plan.climber].player_id).toBe('c');
  });

  it("shows a draft's record", () => {
    const plan = sceneStandingsPlan({ event_type: 'draft', standings: standings({ a: [1, 1], b: [0, 0] }) }, 2);
    expect(plan.rows[0]).toMatchObject({ fromScore: '1–0', toScore: '2–0' });
  });
});

describe('sceneReseedFrame', () => {
  const deal = dealOf([4, 4]);
  const layout = sceneDealLayout(tv, [4, 4], 'Winter Cup', 3);
  const board = sceneBoardLayout(tv, 8);
  const rows = Array.from({ length: 8 }, (_, index) => ({ before: index, after: (index + 3) % 8, from: index, to: index + 4 }));

  it('holds the old order, counts the points, then moves the rows and marks the climber', () => {
    const start = sceneReseedFrame(1400, rows, 5, board, deal, layout, 2);
    expect(start.rows[0]).toMatchObject({ y: board.slots[0].y, rank: 1, points: 0, movedOpacity: 0, climber: false });
    const moved = sceneReseedFrame(4000, rows, 5, board, deal, layout, 2);
    expect(moved.rows[0]).toMatchObject({ y: board.slots[3].y, rank: 4, points: 4, counted: true, movedOpacity: 1 });
    expect(moved.rows[5].climber).toBe(true);
    expect(moved.rows[0].climber).toBe(false);
    expect(moved.dots).toMatchObject({ done: 1, current: 2, label: 'Round 1 complete' });
    expect(moved.cards.every((card) => card.opacity === 0)).toBe(true);
  });

  it('clears the board and deals the next round', () => {
    const end = sceneReseedFrame(sceneReseedTimes(deal).length, rows, 5, board, deal, layout, 2);
    expect(end.board.opacity).toBe(0);
    expect(end.cards.every((card) => card.flip === 0 && card.opacity === 1)).toBe(true);
    expect(end.dots.label).toBe('Round 2');
  });

  it('with reduced motion, fades the rows out and back in at their new places', () => {
    const half = sceneReseedFrame(3000, rows, 5, board, deal, layout, 2, true);
    expect(half.rows[0].opacity).toBeCloseTo(0);
    const after = sceneReseedFrame(3200, rows, 5, board, deal, layout, 2, true);
    expect(after.rows[0].y).toBe(board.slots[3].y);
  });
});

describe('sceneBoardLayout', () => {
  it("puts eight on the TV where the design does", () => {
    const board = sceneBoardLayout(tv, 8);
    expect(board).toMatchObject({ scale: 1, rowWidth: 560, rowHeight: 44, title: { x: 360, y: 132, size: 30 } });
    expect(board.slots[0]).toEqual({ x: 360, y: 186 });
    expect(board.slots[7]).toEqual({ x: 360, y: 536 });
  });

  it('takes a second column when the rows would get small', () => {
    const board = sceneBoardLayout(tv, 16);
    expect(board.scale).toBe(1);
    expect(board.slots[8].x).toBeGreaterThan(board.slots[0].x);
    expect(board.slots[8].y).toBe(board.slots[0].y);
  });

  it.each([
    [phone, 4],
    [phone, 16],
    [sideways, 8],
    [sideways, 16],
    [tv, 24],
  ])('keeps every row on the stage', (stage, count) => {
    const board = sceneBoardLayout(stage, count);
    for (const slot of board.slots) {
      expect(slot.x).toBeGreaterThanOrEqual(0);
      expect(slot.x + board.rowWidth * board.scale).toBeLessThanOrEqual(stage.width + 0.01);
      expect(slot.y + board.rowHeight * board.scale).toBeLessThanOrEqual(stage.height + 0.01);
    }
  });
});

describe('sceneChampFrame', () => {
  const layout = sceneChampLayout(tv, 'Jess');
  const head = sceneDealLayout(tv, [4], 'Winter Cup', 3).head;

  it("puts the TV's winner where the design does", () => {
    expect(layout.winner).toEqual({ x: 286, y: 295, scale: 1.86 });
    expect(layout.podium.map((spot) => spot.x)).toEqual([440, 640, 840]);
    expect(layout.text).toMatchObject({ x: 560, y: 214, align: 'left', who: 124 });
  });

  it('turns over third, then second, then first', () => {
    const at = (t: number) => sceneChampFrame(t, 3, layout, head).podium.map((place) => place.card.flip);
    expect(at(1300)).toEqual([180, 180, 0]);
    expect(at(2400)).toEqual([180, 0, 0]);
    expect(at(3900)).toEqual([0, 0, 0]);
  });

  it('ends with the winner big over their art and the others gone', () => {
    const end = sceneChampFrame(SCENE_CHAMP_LENGTH, 3, layout, head);
    expect(end.podium[0].card).toMatchObject({ x: 286, y: 295, scale: 1.86, opacity: 1 });
    expect(end.podium[0].ringed).toBe(true);
    expect(end.podium[1].card.opacity).toBe(0);
    expect(end.podium[0].place.opacity).toBe(0);
    expect(end.art.opacity).toBe(0.5);
    expect(end.art.scale).toBeCloseTo(1, 1);
    expect(end.lines.every((line) => line.opacity === 1 && line.x === 0)).toBe(true);
  });

  it('copes with fewer than three', () => {
    expect(sceneChampFrame(0, 2, layout, head).podium).toHaveLength(2);
  });

  it('stacks the champion under the card on a tall phone', () => {
    const tall = sceneChampLayout(phone, 'Jess');
    expect(tall.text.align).toBe('center');
    expect(tall.text.y).toBeGreaterThan(tall.winner.y + (SCENE_CARD_HEIGHT * tall.winner.scale) / 2);
    const wide = sceneChampLayout(sideways, 'Jess');
    expect(wide.text.align).toBe('left');
    expect(wide.winner.scale).toBeCloseTo(1.86 * (320 / 720));
  });
});

const event: SceneEventLike = {
  event_type: 'tournament',
  players: [
    { player_id: 'a', player_name: 'Ann' },
    { player_id: 'b', player_name: 'Bo' },
    { player_id: 'c', player_name: 'Cy' },
    { player_id: 'd', player_name: 'Di' },
    { player_id: 'e', player_name: 'Ed' },
  ],
  rounds: [
    {
      round_number: 1,
      pods: [
        { pod_index: 1, player_ids: ['e', 'a'], player_decks: {} },
        { pod_index: 0, player_ids: ['c', 'b', 'd'], player_decks: { c: { deck_name: 'Krenko', commander_image_url: 'krenko.jpg' } } },
      ],
    },
    { round_number: 2, pods: [{ pod_index: 0, player_ids: ['a', 'b', 'c', 'd'], player_decks: {} }] },
  ],
  draft_decks: [],
  standings: standings({ a: [4], b: [1], c: [3], d: [2], e: [0] }),
};

describe('sceneDealPlan', () => {
  it("deals the server's pods, in pod order, from the players as listed", () => {
    const plan = sceneDealPlan(event, 1);
    expect(plan.cards.map((card) => card.player_id)).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(plan.seats).toEqual([
      { pod: 1, seat: 1 },
      { pod: 0, seat: 1 },
      { pod: 0, seat: 0 },
      { pod: 0, seat: 2 },
      { pod: 1, seat: 0 },
    ]);
    expect(plan.podSizes).toEqual([3, 2]);
    expect(plan.podNames).toEqual(['Pod 1', 'Pod 2']);
    expect(plan.order).toEqual([2, 4, 1, 0, 3]);
    expect(plan.cards[2]).toMatchObject({ art: 'krenko.jpg', line: 'Krenko' });
  });

  it('leaves out a player without a seat, and names a draft\'s pods matches', () => {
    const plan = sceneDealPlan({ ...event, event_type: 'draft' }, 2);
    expect(plan.cards.map((card) => card.player_id)).toEqual(['a', 'b', 'c', 'd']);
    expect(plan.podNames).toEqual(['Match 1']);
  });
});

describe('sceneDeckOf', () => {
  it('takes the deck last played, then the draft deck, then the stand-in', () => {
    expect(sceneDeckOf(event, 'c')).toEqual({ art: 'krenko.jpg', line: 'Krenko' });
    expect(sceneDeckOf({ ...event, draft_decks: [{ player_id: 'a', commander_image_url: 'atraxa.jpg', commander: 'Atraxa', name: 'Mine' }] }, 'a')).toEqual({
      art: 'atraxa.jpg',
      line: 'Atraxa',
    });
    const fallback = sceneDeckFallback([
      { player_id: 'a', commander_image_url: null, commander: 'None' },
      { player_id: 'a', commander_image_url: 'old.jpg', commander: 'Old', disabled: true },
      { player_id: 'a', commander_image_url: 'zur.jpg', commander: 'Zur' },
      { player_id: 'a', commander_image_url: 'later.jpg', commander: 'Later' },
    ]);
    expect(sceneDeckOf(event, 'a', fallback)).toEqual({ art: 'zur.jpg', line: 'Zur' });
    expect(sceneDeckOf(event, 'b')).toEqual({ art: null, line: null });
  });
});

describe('sceneChampionPlan', () => {
  it("is the top three and the champion's points and wins", () => {
    const plan = sceneChampionPlan(event);
    expect(plan.podium).toEqual([
      { player_id: 'a', name: 'A', place: '1st' },
      { player_id: 'c', name: 'C', place: '2nd' },
      { player_id: 'd', name: 'D', place: '3rd' },
    ]);
    expect(plan.figures).toEqual([
      { value: 4, word: 'points' },
      { value: 1, word: 'win' },
    ]);
  });

  it("is a draft champion's wins and losses", () => {
    const plan = sceneChampionPlan({ event_type: 'draft', standings: [{ player_id: 'a', player_name: 'A', total_points: 2, wins: 2, round_points: [1, 1, 0] }] });
    expect(plan.figures).toEqual([
      { value: 2, word: 'wins' },
      { value: 1, word: 'loss' },
    ]);
  });
});

describe('sceneSubline', () => {
  it('counts the players and the rounds', () => {
    expect(sceneSubline(8, 3)).toBe('8 players · 3 rounds');
    expect(sceneSubline(4, 1)).toBe('4 players · 1 round');
  });
});
