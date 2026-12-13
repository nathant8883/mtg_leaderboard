import { describe, expect, it } from 'vitest';
import { WIZARD_INTRO, WIZARD_INTRO_SETTLED, wizardIntroFrame, wizardIntroHandoff, wizardIntroLockupTop, wizardIntroStageGuess, type WizardIntroStage } from '../src';

// A 390-wide phone at the wordmark's full size: the knot in the middle, his slot where the design measured it
const stage: WizardIntroStage = { knot: { x: 195, y: 422 }, pal: { width: 79, height: 82.68, foot: { x: 158, y: 442.68 } } };
const at = (t: number, ready: number | null = 0) => wizardIntroFrame(t, ready, stage);

describe('the wizard launch intro', () => {
  it('starts on the splash: the knot alone, whole and still, nothing else drawn', () => {
    const f = at(0);
    expect(f.knot).toEqual({ opacity: 1, scale: 1, rotate: 0, part: 0 });
    expect(f.splash.opacity).toBe(1);
    expect(f.pal.visible).toBe(false);
    expect(f.cards).toEqual([]);
    expect(f.ring).toBeNull();
    expect(f.star).toBeNull();
    expect(f.letters.p.opacity).toBe(0);
    expect(f.letters.rest.opacity).toBe(0);
    expect(f.bar.opacity).toBe(0);
    expect(f.intro.opacity).toBe(1);
    expect(f.done).toBe(false);
  });

  it('breathes, then spins the knot down into a puff by 270', () => {
    expect(at(60).knot.scale).toBeCloseTo(0.94, 2);
    expect(at(120).knot.scale).toBeCloseTo(1, 5);
    const end = at(270).knot;
    expect(end.scale).toBeCloseTo(0, 5);
    expect(end.rotate).toBe(90);
    expect(end.part).toBe(10);
    expect(at(270).splash.opacity).toBe(0);
  });

  it('throws five cards out to 96pt by 400, one per colour, a fifth of a turn apart from the top', () => {
    const cards = at(400).cards;
    expect(cards.map((c) => c.colour)).toEqual(['w', 'u', 'b', 'r', 'g']);
    expect(cards[0].x).toBeCloseTo(195, 5);
    expect(cards[0].y).toBeCloseTo(422 - 96, 5);
    for (const c of cards) expect(Math.hypot(c.x - 195, c.y - 422)).toBeCloseTo(96, 5);
    expect(cards[0].width).toBeCloseTo(17 * 1.5, 5);
  });

  it('pops him in big where the knot was, with a ring, and lands him with a squash', () => {
    expect(at(249).pal.visible).toBe(false);
    const popped = at(480).pal;
    expect(popped.visible).toBe(true);
    expect(popped.scale).toBeCloseTo(WIZARD_INTRO.big, 5);
    expect(popped.rotate).toBeCloseTo(0, 5);
    expect(popped.x).toBe(195);
    expect(popped.y).toBeCloseTo(422 + (82.68 * 1.8) / 2, 5);
    expect(at(300).ring?.radius).toBeGreaterThan(30);
    expect(at(540).ring).toBeNull();
    expect(at(530).pal.scaleX).toBeGreaterThan(1);
    expect(at(530).pal.scaleY).toBeLessThan(1);
  });

  it('catches the cards one after another: the last is in his hands at 640', () => {
    expect(at(521).cards).toHaveLength(4);
    expect(at(600).cards).toHaveLength(2);
    expect(at(641).cards).toHaveLength(0);
  });

  it('twinkles his sparkles and flicks a star off his hat', () => {
    expect(at(680).sparkles.scale).toBeCloseTo(1.4, 5);
    expect(at(680).sparkles.rotate).toBeCloseTo(25, 5);
    expect(at(725).star?.scale).toBeCloseTo(1.2, 5);
    expect(at(600).star).toBeNull();
    expect(at(840).star).toBeNull();
  });

  it('settles him into the wordmark as the letters slide in and the bar fills, all by 1100', () => {
    const f = at(1100);
    expect(f.pal.x).toBe(158);
    expect(f.pal.y).toBeCloseTo(442.68, 5);
    expect(f.pal.scale).toBeCloseTo(1, 5);
    expect(f.letters.p).toEqual({ x: 0, opacity: 1 });
    expect(f.letters.rest).toEqual({ x: 0, opacity: 1 });
    expect(f.bar).toEqual({ y: 442.68 + 26, opacity: 1, from: 0, to: 1 });
    expect(at(850).letters.p.x).toBeLessThan(0);
    expect(at(850).letters.rest.x).toBeGreaterThan(0);
  });

  it('never hands off before the finished wordmark has held, even when the app was ready at once', () => {
    expect(wizardIntroHandoff(0)).toBe(WIZARD_INTRO_SETTLED);
    expect(WIZARD_INTRO_SETTLED).toBe(1600);
    expect(at(1599, 0).intro.opacity).toBe(1);
    expect(at(1599, 0).home.opacity).toBe(0);
    expect(at(1599, 0).lockup.opacity).toBe(1);
  });

  it('never hands off before the app is ready, and starts the moment it is', () => {
    expect(wizardIntroHandoff(null)).toBe(Number.POSITIVE_INFINITY);
    expect(at(5000, null).done).toBe(false);
    expect(at(5000, null).intro.opacity).toBe(1);
    expect(wizardIntroHandoff(2345)).toBe(2345);
    expect(at(2345 + 600, 2345).home.opacity).toBe(0);
    expect(at(2345 + 700, 2345).home.opacity).toBeGreaterThan(0);
    expect(at(2345 + WIZARD_INTRO.hand, 2345).done).toBe(true);
    expect(at(2345 + WIZARD_INTRO.hand - 1, 2345).done).toBe(false);
  });

  it('hands off: a crouch, a hop, the cards thrown out, the lockup lifting away, the app in', () => {
    const H = WIZARD_INTRO_SETTLED;
    expect(at(H + 60).pal.scaleY).toBeCloseTo(0.9, 5);
    expect(at(H + 240).pal.y).toBeCloseTo(442.68 - 22, 5);
    const thrown = at(H + 300).cards;
    expect(thrown).toHaveLength(5);
    expect(thrown[0].x).toBeLessThan(158);
    expect(thrown[4].x).toBeGreaterThan(158);
    // the burst plays out on its own for half a second before the app comes in
    const burst = at(H + 560);
    expect(burst.cards).toHaveLength(5);
    expect(burst.lockup.opacity).toBe(1);
    expect(burst.home.opacity).toBe(0);
    const end = at(H + WIZARD_INTRO.hand);
    expect(end.lockup.opacity).toBe(0);
    expect(end.intro.opacity).toBe(0);
    expect(end.home).toEqual({ opacity: 1, translateY: 0 });
    expect(end.done).toBe(true);
  });

  it('shuffles when the app is slow: a card over his hat each hop, hands taking turns, the bar sweeping', () => {
    const first = at(1600 + 0.35 * 600, null);
    expect(first.cards).toHaveLength(1);
    expect(first.cards[0].colour).toBe('w');
    expect(first.cards[0].y).toBeLessThan(442.68 - 82.68);
    const second = at(1600 + 600 + 0.1 * 600, null);
    expect(second.cards[0].colour).toBe('u');
    // the first hop goes left to right, the next right to left
    expect(at(1600 + 0.05 * 600, null).cards[0].x).toBeGreaterThan(158);
    expect(at(1600 + 600 + 0.05 * 600, null).cards[0].x).toBeLessThan(158);
    expect(at(1600 + 0.85 * 600, null).cards).toHaveLength(0);
    const bar = at(1600 + 600, null).bar;
    expect(bar.to - bar.from).toBeCloseTo(0.36, 5);
  });

  it('can hand off from the middle of a shuffle', () => {
    const f = at(1600 + 900 + WIZARD_INTRO.hand, 1600 + 900);
    expect(f.done).toBe(true);
  });

  it('with reduced motion fades the knot to his still wordmark, then to the app once ready', () => {
    const still = (t: number, ready: number | null) => wizardIntroFrame(t, ready, stage, true);
    expect(still(0, 0).knot.opacity).toBe(1);
    expect(still(0, 0).pal.opacity).toBe(0);
    const shown = still(200, null);
    expect(shown.knot.opacity).toBe(0);
    expect(shown.pal).toMatchObject({ opacity: 1, x: 158, y: 442.68, scale: 1 });
    expect(shown.bar).toMatchObject({ opacity: 1, from: 0, to: 1 });
    expect(shown.cards).toEqual([]);
    expect(still(10000, null).done).toBe(false);
    expect(still(500, 300).done).toBe(false);
    expect(still(540, 300).done).toBe(true);
    expect(still(420, 300).home.translateY).toBe(0);
  });

  it('scales with the wordmark on a narrower phone', () => {
    const small = wizardIntroStageGuess({ x: 160, y: 380 }, 64);
    expect(small.pal.height).toBeCloseTo(64 * 1.06, 5);
    expect(small.pal.foot.y).toBeCloseTo(wizardIntroLockupTop(380, 64) + 64 * 1.06, 5);
    const c = wizardIntroFrame(400, 0, small).cards[0];
    expect(Math.hypot(c.x - 160, c.y - 380)).toBeCloseTo((96 * 64 * 1.06) / 82.68, 5);
  });
});
