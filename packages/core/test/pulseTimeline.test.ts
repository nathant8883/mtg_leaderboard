import { describe, expect, it } from 'vitest';
import {
  PULSE_BAR_MS,
  PULSE_BAR_STAGGER_MS,
  PULSE_COUNT_MS,
  PULSE_GLIDE_MS,
  PULSE_STEP_MS,
  clamp01,
  countUp,
  easeOutBack,
  easeOutCubic,
  pulseBar,
  pulseReducedMotion,
  pulseTimeline,
  pulseFlowLoopMs,
  pulseFlowOffset,
  pulseFlowFrame,
  PULSE_FLOW_PX_PER_S,
} from '../src';

/**
 * window.setT from the design's screens/home.html with the DOM taken out: the
 * same arithmetic, returning what it would have written to the page.
 */
function mockSetT(t: number, cardCount: number, to: number, bars: number) {
  const STEP = 2600, GLIDE = 520;
  const ease = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : 1 - Math.pow(1 - x, 3));
  const stops = cardCount - 1, cycle = stops * STEP;
  const tc = t % cycle, k = Math.floor(tc / STEP), g = ease((tc - k * STEP - (STEP - GLIDE)) / GLIDE);
  const shown = k === stops - 1 ? (stops - 1) * (1 - g) : k + g;
  const cards = Array.from({ length: cardCount }, (_, i) => {
    const t0 = Math.max(0, (i - 1) * STEP - GLIDE), p = tc - t0;
    return {
      count: Math.round(to * ease(p / 900)),
      bars: Array.from({ length: bars }, (_, j) => ease((p - j * 70) / 700)),
    };
  });
  return { shown, dot: Math.round(shown), cards };
}

describe('easing', () => {
  it('clamp01 keeps a value in 0-1', () => {
    expect([-2, 0, 0.3, 1, 7].map(clamp01)).toEqual([0, 0, 0.3, 1, 1]);
  });

  it('easeOutCubic starts fast, lands softly and is clamped', () => {
    expect(easeOutCubic(0)).toBe(0);
    expect(easeOutCubic(1)).toBe(1);
    expect(easeOutCubic(0.5)).toBe(0.875);
    expect(easeOutCubic(-1)).toBe(0);
    expect(easeOutCubic(2)).toBe(1);
  });

  it('easeOutBack overshoots, then settles on 1', () => {
    expect(easeOutBack(0)).toBeCloseTo(0, 12);
    expect(easeOutBack(1)).toBe(1);
    expect(easeOutBack(0.7)).toBeGreaterThan(1);
    expect(easeOutBack(-3)).toBeCloseTo(0, 12);
    expect(easeOutBack(3)).toBe(1);
  });
});

describe('pulseTimeline', () => {
  it('uses the mock\'s timings', () => {
    expect([PULSE_STEP_MS, PULSE_GLIDE_MS, PULSE_COUNT_MS, PULSE_BAR_STAGGER_MS, PULSE_BAR_MS]).toEqual([2600, 520, 900, 70, 700]);
  });

  it('is the mock\'s setT, frame for frame', () => {
    for (const cardCount of [3, 4, 7, 10]) {
      const cycle = (cardCount - 1) * PULSE_STEP_MS;
      // Two full loops and a little more; the worst difference over all of it must be nothing
      let frames = 0, indexOff = 0, barOff = 0, dotsOff = 0, countsOff = 0;
      for (let t = 0; t <= cycle * 2 + 400; t += 37) {
        const mock = mockSetT(t, cardCount, 4321, 5);
        const frame = pulseTimeline(t, cardCount);
        frames++;
        indexOff = Math.max(indexOff, Math.abs(frame.index - mock.shown));
        if (frame.activeDot !== mock.dot) dotsOff++;
        frame.cards.forEach((card, i) => {
          if (countUp(4321, card.progress) !== mock.cards[i].count) countsOff++;
          mock.cards[i].bars.forEach((scale, j) => { barOff = Math.max(barOff, Math.abs(pulseBar(card.elapsed, j) - scale)); });
        });
      }
      expect(frames).toBeGreaterThan(280);
      expect({ cardCount, indexOff, barOff, dotsOff, countsOff }).toEqual({ cardCount, indexOff: 0, barOff: 0, dotsOff: 0, countsOff: 0 });
    }
  });

  it('starts on the first card with nothing counted', () => {
    const frame = pulseTimeline(0, 7);
    expect(frame.index).toBe(0);
    expect(frame.activeDot).toBe(0);
    // Two cards on screen: seven cards rest in six places
    expect(frame.dots).toBe(6);
    expect(frame.cards).toHaveLength(7);
    expect(frame.cards.map((c) => c.progress)).toEqual([0, 0, 0, 0, 0, 0, 0]);
  });

  it('rests, then glides one card at a time', () => {
    const rest = PULSE_STEP_MS - PULSE_GLIDE_MS;
    expect(pulseTimeline(rest, 7).index).toBe(0);
    // Half-way through the glide, eased: most of the way there
    expect(pulseTimeline(rest + PULSE_GLIDE_MS / 2, 7).index).toBeCloseTo(0.875, 10);
    for (let k = 0; k < 6; k++) {
      expect(pulseTimeline(k * PULSE_STEP_MS, 7).index).toBe(k);
      expect(pulseTimeline(k * PULSE_STEP_MS + rest, 7).index).toBe(k);
      expect(pulseTimeline(k * PULSE_STEP_MS, 7).activeDot).toBe(k);
    }
    // Never more than one card in a step
    for (let t = 0; t < 4 * PULSE_STEP_MS; t += 20) {
      const { index } = pulseTimeline(t, 7);
      const step = Math.floor(t / PULSE_STEP_MS);
      expect(index).toBeGreaterThanOrEqual(step);
      expect(index).toBeLessThanOrEqual(step + 1);
    }
  });

  it('lights the next dot half-way through a glide', () => {
    const glideStart = PULSE_STEP_MS - PULSE_GLIDE_MS;
    expect(pulseTimeline(glideStart + 10, 7).activeDot).toBe(0);
    expect(pulseTimeline(glideStart + PULSE_GLIDE_MS * 0.9, 7).activeDot).toBe(1);
  });

  it('glides back to the start after the last card, then goes round again', () => {
    const last = 5 * PULSE_STEP_MS;
    const rest = PULSE_STEP_MS - PULSE_GLIDE_MS;
    expect(pulseTimeline(last, 7).index).toBe(5);
    expect(pulseTimeline(last + rest, 7).index).toBe(5);
    const back = pulseTimeline(last + rest + PULSE_GLIDE_MS / 2, 7).index;
    expect(back).toBeCloseTo(5 * (1 - 0.875), 10);
    expect(pulseTimeline(last + PULSE_STEP_MS - 1, 7).index).toBeLessThan(0.001);
    // The loop: one full cycle later is the same frame
    const cycle = 6 * PULSE_STEP_MS;
    expect(pulseTimeline(cycle, 7)).toEqual(pulseTimeline(0, 7));
    expect(pulseTimeline(cycle + 3333, 7)).toEqual(pulseTimeline(3333, 7));
  });

  it('counts a card up over 900ms as it comes into view', () => {
    // The two cards on screen at the start count from the beginning
    const early = pulseTimeline(450, 7);
    expect(early.cards[0].elapsed).toBe(450);
    expect(early.cards[1].elapsed).toBe(450);
    expect(early.cards[0].progress).toBe(0.875);
    expect(countUp(43, early.cards[0].progress)).toBe(38);
    expect(pulseTimeline(PULSE_COUNT_MS, 7).cards[0].progress).toBe(1);

    // The third starts as the first glide begins, the fourth one step later
    const thirdStart = PULSE_STEP_MS - PULSE_GLIDE_MS;
    expect(pulseTimeline(thirdStart - 1, 7).cards[2].progress).toBe(0);
    expect(pulseTimeline(thirdStart - 1, 7).cards[2].elapsed).toBe(-1);
    expect(pulseTimeline(thirdStart + 450, 7).cards[2].progress).toBe(0.875);
    expect(pulseTimeline(thirdStart + 900, 7).cards[2].progress).toBe(1);
    expect(pulseTimeline(thirdStart + PULSE_STEP_MS, 7).cards[3].elapsed).toBe(0);
    // Cards still to come sit at zero
    expect(pulseTimeline(thirdStart + 900, 7).cards.slice(3).map((c) => c.progress)).toEqual([0, 0, 0, 0]);
  });

  it('has nothing to glide to when every card fits: counts once and stays', () => {
    for (const count of [0, 1, 2]) {
      const late = pulseTimeline(60_000, count);
      expect(late.index).toBe(0);
      expect(late.activeDot).toBe(0);
      expect(late.dots).toBe(1);
      expect(late.cards).toHaveLength(count);
      expect(late.cards.every((c) => c.progress === 1)).toBe(true);
    }
    expect(pulseTimeline(450, 2).cards.map((c) => c.progress)).toEqual([0.875, 0.875]);
  });

  it('takes the number of cards that fit on screen', () => {
    // One at a time: every card is a resting place and starts with its own glide
    const one = pulseTimeline(PULSE_STEP_MS - PULSE_GLIDE_MS, 4, { visible: 1 });
    expect(one.dots).toBe(4);
    expect(one.cards.map((c) => c.elapsed)).toEqual([2080, 0, -2600, -5200]);
    // Three at a time on a wide screen
    const three = pulseTimeline(0, 7, { visible: 3 });
    expect(three.dots).toBe(5);
    expect(three.cards.slice(0, 4).map((c) => c.elapsed)).toEqual([0, 0, 0, -2080]);
    // Part cards don't count
    expect(pulseTimeline(0, 7, { visible: 2.6 }).dots).toBe(6);
    expect(pulseTimeline(0, 7, { visible: 0 }).dots).toBe(7);
  });

  it('treats time before the start, or no time at all, as the start', () => {
    expect(pulseTimeline(-500, 7)).toEqual(pulseTimeline(0, 7));
    expect(pulseTimeline(NaN, 7)).toEqual(pulseTimeline(0, 7));
    expect(pulseTimeline(Infinity, 7)).toEqual(pulseTimeline(0, 7));
  });
});

describe('countUp', () => {
  it('rounds to a whole number on the way to the target', () => {
    expect(countUp(43, 0)).toBe(0);
    expect(countUp(43, 0.5)).toBe(22);
    expect(countUp(43, 1)).toBe(43);
    expect(countUp(0, 0.7)).toBe(0);
    expect(countUp(1042, 0.999)).toBe(1041);
  });
});

describe('pulseBar', () => {
  it('grows each bar over 700ms, 70ms after the one before', () => {
    expect([0, 1, 2, 3, 4].map((j) => pulseBar(0, j))).toEqual([0, 0, 0, 0, 0]);
    expect(pulseBar(350, 0)).toBe(0.875);
    expect(pulseBar(350 + 70, 1)).toBe(0.875);
    expect(pulseBar(350 + 280, 4)).toBe(0.875);
    expect(pulseBar(700, 0)).toBe(1);
    expect(pulseBar(700, 1)).toBeLessThan(1);
    expect(pulseBar(700 + 4 * 70, 4)).toBe(1);
    // Not yet on screen
    expect(pulseBar(-100, 0)).toBe(0);
  });
});

describe('pulseReducedMotion', () => {
  it('does not glide and shows every final number and full bar', () => {
    const still = pulseReducedMotion(7);
    expect(still.index).toBe(0);
    expect(still.activeDot).toBe(0);
    expect(still.dots).toBe(6);
    expect(still.cards).toHaveLength(7);
    for (const card of still.cards) {
      expect(card.progress).toBe(1);
      expect(countUp(43, card.progress)).toBe(43);
      expect([0, 1, 2, 3, 4].map((j) => pulseBar(card.elapsed, j))).toEqual([1, 1, 1, 1, 1]);
    }
    expect(pulseReducedMotion(7, { visible: 1 }).dots).toBe(7);
    expect(pulseReducedMotion(0).cards).toEqual([]);
  });
});

describe('the drift', () => {
  it('moves at a steady speed and loops after one set of cards', () => {
    expect(pulseFlowLoopMs(1176)).toBe(49000);
    expect(pulseFlowLoopMs(0)).toBe(0);
    expect(pulseFlowOffset(0, 1176)).toBe(0);
    expect(pulseFlowOffset(1000, 1176)).toBeCloseTo(PULSE_FLOW_PX_PER_S, 5);
    expect(pulseFlowOffset(49000, 1176)).toBe(0);
    expect(pulseFlowOffset(49000 + 500, 1176)).toBeCloseTo(12, 5);
    expect(pulseFlowOffset(Number.NaN, 1176)).toBe(0);
  });

  it('counts every card up together once, then holds, with one resting place', () => {
    const start = pulseFlowFrame(0, 7);
    expect(start.dots).toBe(1);
    expect(start.cards).toHaveLength(7);
    expect(start.cards.every((card) => card.progress === 0)).toBe(true);
    const done = pulseFlowFrame(PULSE_COUNT_MS, 7);
    expect(done.cards.every((card) => card.progress === 1)).toBe(true);
    expect(pulseFlowFrame(60000, 7).cards[3].progress).toBe(1);
  });
});
