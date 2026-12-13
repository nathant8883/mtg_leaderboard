import { describe, expect, it } from 'vitest';

import {
  CALM_DICE,
  canPickDie,
  DICE,
  dieMoment,
  dieOf,
  diceRollReducer,
  drawDie,
  initialDiceRollState,
  DIE_GROUPS,
  isPlusDie,
  LOUD_DICE,
  PAIR_DICE,
  previewFrame,
  restingFrame,
  rollFace,
  rollSchedule,
  ROLL_MS,
  STOP_GAP_MS,
  REVEAL_AFTER_MS,
  TRIBE_DICE,
  type Pen,
  type PenGradient,
} from '../src';

/** A Pen that records what it's asked to do and fails on anything a canvas or Skia would choke on */
function recordingPen() {
  const calls: string[] = [];
  let depth = 0;
  let maxDepth = 0;
  const finite = (name: string, args: unknown[]) => {
    for (const a of args) {
      if (typeof a === 'number' && !Number.isFinite(a)) throw new Error(`${name} got ${a}: ${JSON.stringify(args)}`);
    }
  };
  const gradient = (): PenGradient => ({
    addColorStop(offset, color) {
      finite('addColorStop', [offset]);
      if (offset < 0 || offset > 1) throw new Error(`stop at ${offset}`);
      if (typeof color !== 'string' || !color) throw new Error('stop without colour');
    },
  });
  const state = {
    fillStyle: '#000' as Pen['fillStyle'],
    strokeStyle: '#000' as Pen['strokeStyle'],
    lineWidth: 1,
    lineJoin: 'miter' as Pen['lineJoin'],
    lineCap: 'butt' as Pen['lineCap'],
    globalAlpha: 1,
    shadowColor: 'rgba(0,0,0,0)',
    shadowBlur: 0,
    shadowOffsetX: 0,
    shadowOffsetY: 0,
    font: '10px Archivo',
    textAlign: 'left' as Pen['textAlign'],
    textBaseline: 'alphabetic' as Pen['textBaseline'],
    lineDashOffset: 0,
  };
  // The transform as a list of moves, kept by save and restore: a path must be built and drawn
  // under one transform, as the phones' Skia pen needs (apps/mobile/src/features/dice/skiaPen.ts)
  let transform = '';
  const transforms: string[] = [];
  let pathUnder: string | null = null;
  const building = new Set(['moveTo', 'lineTo', 'arc', 'arcTo', 'ellipse', 'quadraticCurveTo', 'bezierCurveTo', 'rect', 'closePath']);
  const method = (name: string) => (...args: unknown[]) => {
    finite(name, args);
    calls.push(name);
    if (name === 'save') transforms.push(transform);
    if (name === 'restore') transform = transforms.pop() ?? transform;
    if (name === 'translate' || name === 'rotate' || name === 'scale') transform += `${name}(${args.join(',')})`;
    if (name === 'beginPath') pathUnder = null;
    if (building.has(name) || name === 'fill' || name === 'stroke' || name === 'clip') {
      if (pathUnder === null && building.has(name)) pathUnder = transform;
      else if (pathUnder !== null && pathUnder !== transform) throw new Error(`${name} on a path built under another transform`);
    }
    if (name === 'save') maxDepth = Math.max(maxDepth, ++depth);
    if (name === 'restore' && --depth < 0) throw new Error('restore without save');
    // Only the cuts the phones carry (apps/mobile/src/features/dice/diceFonts.ts)
    if ((name === 'fillText' || name === 'strokeText') && !/^((300|700|800|900) \d+(\.\d+)?px Archivo|700 \d+(\.\d+)?px Eczar)$/.test(state.font)) throw new Error(`font ${state.font}`);
    if ((name === 'arc' || name === 'ellipse') && (args as number[]).slice(2, name === 'arc' ? 3 : 4).some((r) => r < 0)) throw new Error(`${name} radius < 0`);
  };
  const pen = new Proxy(state, {
    get(target, key: string) {
      if (key in target) return target[key as keyof typeof target];
      if (key === 'createLinearGradient' || key === 'createRadialGradient') {
        return (...args: number[]) => {
          finite(key, args);
          if (key === 'createRadialGradient' && (args[2] < 0 || args[5] < 0)) throw new Error('radius < 0');
          return gradient();
        };
      }
      return method(key);
    },
    set(target, key: string, value) {
      if (!(key in target)) throw new Error(`unknown setting ${key}`);
      if (typeof value === 'number' && !Number.isFinite(value)) throw new Error(`${key} = ${value}`);
      if (key === 'globalAlpha' && (value < 0 || value > 1)) throw new Error(`alpha ${value}`);
      (target as Record<string, unknown>)[key] = value;
      return true;
    },
  }) as unknown as Pen;
  return { pen, calls, depth: () => depth, maxDepth: () => maxDepth };
}

describe('dice catalog', () => {
  it('has the calm, loud, tribe and pair dice, Standard first', () => {
    expect(DICE.map((d) => d.id)).toEqual([...CALM_DICE, ...LOUD_DICE, ...TRIBE_DICE, ...PAIR_DICE]);
    expect(DICE[0].id).toBe('standard');
    expect(new Set(DICE.map((d) => d.id)).size).toBe(34);
  });

  it('puts every die but the calm eight behind Plus', () => {
    expect(DICE.filter((d) => !d.plus).map((d) => d.id)).toEqual([...CALM_DICE]);
    for (const id of [...LOUD_DICE, ...TRIBE_DICE, ...PAIR_DICE]) expect(isPlusDie(id)).toBe(true);
    expect(isPlusDie('neon')).toBe(false);
  });

  it('groups them for Customize: Dice, Tribes, Colour pairs', () => {
    expect(DIE_GROUPS.map((g) => g.title)).toEqual(['Dice', 'Tribes', 'Colour pairs']);
    expect(DIE_GROUPS.flatMap((g) => g.dice)).toEqual(DICE);
    expect(DIE_GROUPS[1].dice.map((d) => d.id)).toEqual([...TRIBE_DICE]);
    expect(DIE_GROUPS[2].dice.map((d) => d.name)).toEqual(['Fliers', 'Mill', 'Sacrifice', 'Stompy', 'Tokens', 'Lifedrain', 'Spells', 'Graveyard', 'Equipment', 'Counters']);
    expect(DIE_GROUPS[2].dice.map((d) => d.colours)).toEqual([
      'White–Blue',
      'Blue–Black',
      'Black–Red',
      'Red–Green',
      'Green–White',
      'White–Black',
      'Blue–Red',
      'Black–Green',
      'Red–White',
      'Green–Blue',
    ]);
  });

  it('rolls Standard for no die or one it does not know', () => {
    expect(dieOf(null)).toBe('standard');
    expect(dieOf(undefined)).toBe('standard');
    expect(dieOf('d20')).toBe('standard');
    expect(dieOf('molten')).toBe('molten');
    expect(dieOf('pair-wu')).toBe('pair-wu');
    expect(dieOf('pair-uw')).toBe('standard');
  });

  it('lets anyone pick a calm die and any other with Plus, or the one they have', () => {
    expect(canPickDie('marble', { hasPlus: false })).toBe(true);
    expect(canPickDie('molten', { hasPlus: false })).toBe(false);
    expect(canPickDie('molten', { hasPlus: true })).toBe(true);
    expect(canPickDie('molten', { hasPlus: false, current: 'molten' })).toBe(true);
    expect(canPickDie('void', { hasPlus: false, current: 'molten' })).toBe(false);
    expect(canPickDie('dragon', { hasPlus: false })).toBe(false);
    expect(canPickDie('dragon', { hasPlus: true })).toBe(true);
    expect(canPickDie('pair-rw', { hasPlus: false })).toBe(false);
    expect(canPickDie('pair-rw', { hasPlus: false, current: 'pair-rw' })).toBe(true);
  });
});

describe('the roll in time', () => {
  it('lands every die after the roll, one every gap, in a shuffled order', () => {
    const keys = [0.9, 0.1, 0.5, 0.3];
    let i = 0;
    const { lands, revealAt } = rollSchedule([1, 2, 3, 4], () => keys[i++]);
    expect(lands).toEqual({ 2: ROLL_MS, 4: ROLL_MS + STOP_GAP_MS, 3: ROLL_MS + 2 * STOP_GAP_MS, 1: ROLL_MS + 3 * STOP_GAP_MS });
    expect(revealAt).toBe(ROLL_MS + 3 * STOP_GAP_MS + REVEAL_AFTER_MS);
  });

  it('flicks through faces while rolling, slowing down, and shows its own once landed', () => {
    const faces = Array.from({ length: 30 }, (_, k) => rollFace(k * 50, 1500, null, 1));
    expect(new Set(faces).size).toBeGreaterThan(5);
    faces.forEach((f) => expect(f).toBeGreaterThanOrEqual(1));
    faces.forEach((f) => expect(f).toBeLessThanOrEqual(20));
    expect(rollFace(1500, 1500, 17, 1)).toBe(17);
    // Landed but the game has not given it a face yet: it keeps the last flick
    expect(rollFace(1600, 1500, null, 1)).toBe(rollFace(1500, 1500, null, 1));
    // Different seats flick different faces
    expect(rollFace(400, 1500, null, 1)).not.toBe(rollFace(400, 1500, null, 2));
  });

  it('keeps when each die rolled, lands, won and lost', () => {
    let s = diceRollReducer(initialDiceRollState, { type: 'start', values: { 1: 3, 2: 4, 3: 5 }, now: 1000, lands: { 1: 1500, 2: 1700, 3: 1900 } });
    s = diceRollReducer(s, { type: 'stopDie', position: 1, value: 20 });
    s = diceRollReducer(s, { type: 'stopDie', position: 2, value: 5 });
    s = diceRollReducer(s, { type: 'stopDie', position: 3, value: 5 });
    s = diceRollReducer(s, { type: 'reveal', positions: [1, 2, 3], now: 3200 });
    expect(dieMoment(s.dice[1], 3500)).toEqual({ t: 2500, landAt: 1500, value: 20, winAt: 2200, lostAt: null });
    expect(dieMoment(s.dice[2], 3500)).toEqual({ t: 2500, landAt: 1700, value: 5, winAt: null, lostAt: 2200 });
  });

  it('re-rolls a tie with fresh times and leaves the rest out', () => {
    let s = diceRollReducer(initialDiceRollState, { type: 'start', values: { 1: 1, 2: 1, 3: 1 }, now: 0, lands: { 1: 1500, 2: 1700, 3: 1900 } });
    s = diceRollReducer(s, { type: 'stopDie', position: 1, value: 12 });
    s = diceRollReducer(s, { type: 'stopDie', position: 2, value: 12 });
    s = diceRollReducer(s, { type: 'stopDie', position: 3, value: 4 });
    s = diceRollReducer(s, { type: 'reveal', positions: [1, 2, 3], now: 2200 });
    expect(s.outcome).toEqual({ type: 'tie', positions: [1, 2] });
    expect(s.dice[3].lostAt).toBe(2200);
    expect(s.dice[1].lostAt).toBeUndefined();
    s = diceRollReducer(s, { type: 'startTiebreaker', positions: [1, 2], values: { 1: 2, 2: 2 }, now: 3200, lands: { 1: 1400, 2: 1200 } });
    expect(dieMoment(s.dice[2], 3300)).toEqual({ t: 100, landAt: 1200, value: null, winAt: null, lostAt: null });
  });

  it('has no times for a roll started without them', () => {
    const s = diceRollReducer(initialDiceRollState, { type: 'start', values: { 1: 3 } });
    expect(dieMoment(s.dice[1], 100)).toBeNull();
  });
});

describe('drawing the dice', () => {
  const moments = [0, 30, 200, 700, 1399, 1400, 1500, 1720, 1999, 2000, 2100, 2400, 2900, 3500, 4100];

  it.each(DICE.map((d) => d.id))('%s draws every moment of a roll, a win and a loss', (id) => {
    for (const [w, h] of [[300, 200], [140, 150], [420, 190]]) {
      for (const t of moments) {
        for (const ending of ['win', 'lose', 'none'] as const) {
          const r = recordingPen();
          drawDie(r.pen, {
            die: id,
            w,
            h,
            size: 80,
            seat: 1 + (t % 6),
            t,
            landAt: 1400,
            value: t >= 1400 ? 17 : null,
            winAt: ending === 'win' ? 2000 : null,
            lostAt: ending === 'lose' ? 2000 : null,
          });
          expect(r.depth()).toBe(0);
          expect(r.calls).toContain('fill');
        }
      }
    }
  });

  it('the test pen catches a path drawn across a transform change', () => {
    const { pen } = recordingPen();
    pen.beginPath();
    pen.moveTo(0, 0);
    pen.translate(1, 1);
    expect(() => pen.lineTo(2, 2)).toThrow();
    const ok = recordingPen().pen;
    ok.save();
    ok.translate(1, 1);
    ok.beginPath();
    ok.arc(0, 0, 1, 0, 1);
    ok.save();
    ok.restore();
    ok.fill();
    ok.restore();
  });

  it('shows its face once landed (Mech on its seven-segment readout)', () => {
    for (const d of DICE.filter((x) => x.id !== 'mech')) {
      const texts: string[] = [];
      const r = recordingPen();
      const pen = new Proxy(r.pen, {
        get(target, key: string) {
          if (key === 'fillText') return (text: string, ...rest: number[]) => { texts.push(text); return (target.fillText as (...a: unknown[]) => void)(text, ...rest); };
          return target[key as keyof Pen];
        },
        set(target, key: string, value) { (target as unknown as Record<string, unknown>)[key] = value; return true; },
      });
      drawDie(pen, restingFrame(d.id, 1, 300, 200));
      expect(texts).toContain(String(d.face));
    }
  });

  it('loops the preview', () => {
    expect(previewFrame('molten', 500, 6, 300, 200).t).toBe(500);
    expect(previewFrame('molten', 4700, 6, 300, 200).t).toBe(500);
    expect(previewFrame('nonsense', 0, 1, 300, 200).die).toBe('standard');
  });
});
