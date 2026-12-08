import { describe, expect, it } from 'vitest';
import { LAUNCH_CARDS, LAUNCH_STAGE, LAUNCH_WORDMARK, launchLayout, launchScene, launchWordmarkSize } from '../src';

describe('launchScene', () => {
  it('lays the cards out on the stage as they are at its own size', () => {
    const scene = launchScene(LAUNCH_STAGE.width, LAUNCH_STAGE.height);
    expect(scene.scale).toBe(1);
    expect(scene.cards).toHaveLength(LAUNCH_CARDS.length);
    scene.cards.forEach((card, i) => {
      expect(card.cx).toBe(LAUNCH_CARDS[i].x);
      expect(card.cy).toBeCloseTo(LAUNCH_CARDS[i].y);
      expect(card.w).toBe(LAUNCH_CARDS[i].width);
    });
    expect(scene.emblem.emblem).toBe(true);
  });

  it('scales with the width, keeps top cards to the top and bottom cards to the bottom', () => {
    const scene = launchScene(780, 1500);
    const top = scene.cards.find((c) => c.anchor === 'top')!;
    const bottom = scene.cards.find((c) => c.anchor === 'bottom')!;
    expect(scene.scale).toBe(2);
    expect(top.w).toBe(LAUNCH_CARDS[top.key].width * 2);
    expect(top.cy).toBe(LAUNCH_CARDS[top.key].y * 2);
    expect(1500 - bottom.cy).toBe((LAUNCH_STAGE.height - LAUNCH_CARDS[bottom.key].y) * 2);
  });

  it('runs each gradient across the card from its far corner to its lit one', () => {
    const card = launchScene(390, 867).cards.find((c) => c.emblem)!;
    // The knot's card is lit from its right
    expect(card.glowRun.x2).toBeCloseTo(card.w / 2);
    expect(card.glowRun.x1).toBeCloseTo(-card.w / 2);
    expect(card.edgeStops[0]).toEqual({ offset: card.glow.from, opacity: 0 });
    expect(card.edgeStops.at(-1)!.offset).toBe(1);
    for (const stop of card.edgeStops) expect(stop.opacity).toBeLessThanOrEqual(1);
  });

  it('holds full colour from where a strong glow reaches it', () => {
    const card = launchScene(390, 867).cards.find((c) => c.glow.strength > 1)!;
    const full = card.edgeStops.filter((s) => s.opacity === 1);
    expect(full.length).toBe(2);
    expect(full[0].offset).toBeLessThan(1);
  });

  it('leaves a card with no glow without orange', () => {
    const card = launchScene(390, 867).cards.find((c) => c.glow.strength === 0)!;
    expect(card.edgeStops).toEqual([{ offset: 0, opacity: 0 }]);
  });
});

describe('launchLayout', () => {
  it('puts the words where the design has them on its own screen', () => {
    const { footTop, scene } = launchLayout(390, 867, 330);
    const { wizard, baseline } = LAUNCH_WORDMARK;
    expect(footTop).toBe(Math.round(baseline - (wizard.height - wizard.drop) * 78));
    expect(scene.emblem.cy).toBe(scene.emblem.y);
  });

  it('lets the buttons run down over the bottom cards rather than move the top cards', () => {
    const two = launchLayout(390, 844, 330);
    const three = launchLayout(390, 844, 394);
    expect(three.footTop).toBe(two.footTop);
    expect(three.scene.emblem.cy).toBe(two.scene.emblem.cy);
  });

  it('moves the words down off the knot card on a short screen, and the top cards up only when nothing else fits', () => {
    const roomy = launchLayout(375, 667, 320);
    const crowded = launchLayout(375, 667, 400);
    expect(roomy.scene.emblem.cy).toBeCloseTo(roomy.scene.emblem.y * roomy.scene.scale);
    expect(roomy.footTop + 320).toBeLessThanOrEqual(667);
    expect(crowded.footTop).toBe(667 - 400);
    expect(crowded.scene.emblem.cy).toBeLessThan(roomy.scene.emblem.cy);
  });
});

describe('launchWordmarkSize', () => {
  it('is full size from the stage width up and smaller below it', () => {
    expect(launchWordmarkSize(390)).toBe(LAUNCH_WORDMARK.fontSize);
    expect(launchWordmarkSize(560)).toBe(LAUNCH_WORDMARK.fontSize);
    expect(launchWordmarkSize(320)).toBe(64);
  });
});
