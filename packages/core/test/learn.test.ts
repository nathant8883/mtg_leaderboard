import { describe, expect, it } from 'vitest';

import { LEARN_PANELS, LEARN_TRACK_CALLS } from '../src';

describe('How PodPal works', () => {
  it('has six panels, each with a title and one sentence', () => {
    expect(LEARN_PANELS.map((panel) => panel.key)).toEqual(['pod', 'start', 'track', 'stats', 'power', 'events']);
    for (const panel of LEARN_PANELS) {
      expect(panel.title.length).toBeGreaterThan(0);
      expect(panel.line.endsWith('.')).toBe(true);
    }
  });

  it('keys the centre button in the accent', () => {
    expect(LEARN_TRACK_CALLS.filter((call) => call.accent).map((call) => call.gesture)).toEqual(['Centre']);
  });
});
