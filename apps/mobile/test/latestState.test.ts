import { describe, expect, it } from 'vitest';

import { createLatestState } from '@/features/tracker/game/latestState';

interface Life {
  life: number;
}

/** A press as the live game makes it: read the newest state, add one, send it up */
function press(latest: ReturnType<typeof createLatestState<Life>>, sent: Life[]) {
  const next = { life: latest.current.life + 1 };
  latest.issue(next);
  sent.push(next);
  return next;
}

describe('latest state', () => {
  it('starts from the state it was given', () => {
    const start = { life: 40 };
    expect(createLatestState(start).current).toBe(start);
  });

  it('counts presses that land between draws', () => {
    const latest = createLatestState<Life>({ life: 40 });
    const sent: Life[] = [];
    press(latest, sent);
    press(latest, sent);
    press(latest, sent);
    expect(latest.current.life).toBe(43);
    latest.drawn(sent[2]);
    expect(latest.current.life).toBe(43);
  });

  it('keeps a press made before an older draw reports in', () => {
    // React reports a draw after the fact. A quick second press lands in between:
    // the first press's draw then reports in with a state that is already behind.
    const latest = createLatestState<Life>({ life: 40 });
    const sent: Life[] = [];
    const first = press(latest, sent);
    press(latest, sent);
    latest.drawn(first);
    expect(latest.current.life).toBe(42);
    press(latest, sent);
    expect(sent.map((state) => state.life)).toEqual([41, 42, 43]);
  });

  it('keeps every press of two seats pressing through a run of late draws', () => {
    const latest = createLatestState<Life>({ life: 0 });
    const sent: Life[] = [];
    for (let i = 0; i < 30; i += 1) {
      press(latest, sent);
      press(latest, sent);
      // the draw of the press before last reports in
      if (sent.length >= 2) latest.drawn(sent[sent.length - 2]);
    }
    expect(latest.current.life).toBe(60);
  });

  it('takes a state it did not make', () => {
    const latest = createLatestState<Life>({ life: 40 });
    const sent: Life[] = [];
    press(latest, sent);
    const restored = { life: 12 };
    latest.drawn(restored);
    expect(latest.current).toBe(restored);
    press(latest, sent);
    expect(latest.current.life).toBe(13);
  });
});
