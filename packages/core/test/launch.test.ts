import { describe, expect, it } from 'vitest';
import {
  LAUNCH_CARDS,
  LAUNCH_STAGE,
  LAUNCH_WORDMARK,
  MASCOT,
  launchFootLift,
  launchScene,
  launchWordmarkSize,
} from '../src';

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

  it('scales with the width, keeps bottom cards on the bottom and splits the height difference at the top', () => {
    const scene = launchScene(780, 1500);
    const top = scene.cards.find((c) => c.anchor === 'top')!;
    const source = LAUNCH_CARDS[top.key];
    const bottom = scene.cards.find((c) => c.anchor === 'bottom')!;
    expect(scene.scale).toBe(2);
    expect(top.w).toBe(source.width * 2);
    expect(top.cy).toBe(source.y * 2 + (1500 - LAUNCH_STAGE.height * 2) / 2);
    expect(1500 - bottom.cy).toBe((LAUNCH_STAGE.height - LAUNCH_CARDS[bottom.key].y) * 2);
  });

  it('drops the bottom cards on a screen too short to keep room for them under the words', () => {
    const tall = launchScene(390, 844).cards.find((c) => c.anchor === 'bottom')!;
    const short = launchScene(390, 667).cards.find((c) => c.anchor === 'bottom')!;
    expect(844 - tall.cy).toBe(LAUNCH_STAGE.height - LAUNCH_CARDS[tall.key].y);
    expect(667 - short.cy).toBe(LAUNCH_STAGE.height - LAUNCH_CARDS[short.key].y - 130);
  });

  it('lifts the top cards clear of words that reach up into them', () => {
    const free = launchScene(390, 844);
    const crowded = launchScene(390, 844, 200);
    expect(crowded.emblem.cy).toBeLessThan(free.emblem.cy);
  });

  it('points each card gradient at its lit side', () => {
    const card = launchScene(390, 844).cards.find((c) => c.lit === 0)!;
    expect(card.from).toEqual({ x: 0, y: 0.5 });
    expect(card.to).toEqual({ x: 1, y: 0.5 });
  });
});

describe('launchFootLift', () => {
  it('leaves room for the bottom cards on a tall screen and none on a short one', () => {
    expect(launchFootLift(390, 844)).toBe(130);
    expect(launchFootLift(390, 760)).toBe(60);
    expect(launchFootLift(375, 667)).toBe(0);
  });
});

describe('launchWordmarkSize', () => {
  it('is full size from the stage width up and smaller below it', () => {
    expect(launchWordmarkSize(390)).toBe(LAUNCH_WORDMARK.fontSize);
    expect(launchWordmarkSize(560)).toBe(LAUNCH_WORDMARK.fontSize);
    expect(launchWordmarkSize(320)).toBe(64);
  });
});

describe('MASCOT', () => {
  it('is all paths with something to draw', () => {
    for (const part of MASCOT.parts) {
      expect(part.d).toMatch(/^M[\d.\- ]/);
      expect(part.fill ?? part.stroke).toBeTruthy();
    }
  });
});
