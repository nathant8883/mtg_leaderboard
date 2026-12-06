import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FACING,
  FACINGS,
  FACING_LABELS,
  getFacing,
  getTotalSlots,
  isFacing,
  isSideways,
  normalizeFacing,
  placeSeats,
  seatBands,
  seatGeometry,
  seatGridArea,
  seatGridColumns,
  seatRects,
  seatRotation,
  seatSlotCount,
  seatsRotated,
  setFacing,
  type Facing,
  type MatchState,
  type SeatGeometry,
  type SeatSlot,
} from '../src';

const COUNTS = [2, 3, 4, 5, 6];

/** [col, row, colSpan, rowSpan, rotation] per slot, in position order */
function tuples(geometry: SeatGeometry): number[][] {
  return geometry.slots.map((s) => [s.col, s.row, s.colSpan, s.rowSpan, s.rotation]);
}

/**
 * The live game's table at cdd719e, written out from the code that draws it.
 *
 * Web (apps/web/src/index.css, `.players-grid.layout-table.players-N`): equal
 * 1fr columns (1 for 2 players, 2 for 3-4, 3 for 5-6) over two 1fr rows.
 * ActiveGame and PlayerAssignment render getTotalSlots(N) children in position
 * order and the grid places them left to right, top row first; a slot nobody
 * sits in is an invisible placeholder. `.player-slot:nth-child(k)` is rotated
 * 180deg for the top row.
 *
 * Mobile (apps/mobile/src/features/tracker/layout.ts): slotRows(N) is the same
 * two rows, TableGrid draws them as two flex rows of flex-1 cells, and
 * isTopRow(position, N) is the `rotated` flag.
 */
const TODAY: Record<number, { columns: number; top: number[]; bottom: number[] }> = {
  2: { columns: 1, top: [1], bottom: [2] },
  3: { columns: 2, top: [1, 2], bottom: [3, 4] },
  4: { columns: 2, top: [1, 2], bottom: [3, 4] },
  5: { columns: 3, top: [1, 2, 3], bottom: [4, 5, 6] },
  6: { columns: 3, top: [1, 2, 3], bottom: [4, 5, 6] },
};

/**
 * seats(n, f) from the design's screens/setup.html, copied as written
 * ('out' and 'one' are the mock's names for outward and oneway).
 */
function mockSeats(n: number, f: 'across' | 'out' | 'one'): { cols: string; list: number[][] } {
  const rows: Record<number, number[]> = { 2: [1, 1], 3: [1, 2], 4: [2, 2], 5: [2, 3], 6: [3, 3] };
  if (f === 'out' && n >= 3) {
    const mid = n - 2;
    const out: number[][] = [];
    const c0 = 2;
    out.push([1, 1, 1, 2, 90]);
    if (n === 3) { out.push([2, 1, 1, 1, 180], [2, 2, 1, 1, 0]); return { cols: '0.75fr 1fr', list: out }; }
    const tops = mid - Math.floor(mid / 2), bots = Math.floor(mid / 2);
    const span = tops * bots;
    for (let i = 0; i < tops; i++) out.push([c0 + i * (span / tops), 1, span / tops, 1, 180]);
    for (let i = 0; i < bots; i++) out.push([c0 + i * (span / bots), 2, span / bots, 1, 0]);
    out.push([c0 + span, 1, 1, 2, -90]);
    const end = (span / tops) * 0.8;
    return { cols: `${end}fr repeat(${span}, 1fr) ${end}fr`, list: out };
  }
  if (f === 'out' && n === 2) return { cols: '1fr 1fr', list: [[1, 1, 1, 2, 90], [2, 1, 1, 2, -90]] };
  const [t, b] = rows[n], span = t * b, list: number[][] = [];
  for (let i = 0; i < t; i++) list.push([1 + i * (span / t), 1, span / t, 1, f === 'one' ? 0 : 180]);
  for (let i = 0; i < b; i++) list.push([1 + i * (span / b), 2, span / b, 1, 0]);
  return { cols: `repeat(${span}, 1fr)`, list };
}

/** "0.8fr repeat(2, 1fr) 0.8fr" as [0.8, 1, 1, 0.8] */
function parseCols(cols: string): number[] {
  const weights: number[] = [];
  for (const part of cols.match(/repeat\([^)]*\)|[\d.]+fr/g) ?? []) {
    const repeat = /repeat\((\d+),\s*([\d.]+)fr\)/.exec(part);
    if (repeat) weights.push(...Array.from({ length: Number(repeat[1]) }, () => Number(repeat[2])));
    else weights.push(parseFloat(part));
  }
  return weights;
}

/** The boxes the mock's felt draws: 844x390 less padding, 6px gap */
function mockRects(n: number, f: 'across' | 'out' | 'one') {
  const { cols, list } = mockSeats(n, f);
  const slots = list.map(([col, row, colSpan, rowSpan, rotation], i) => ({ position: i + 1, col, row, colSpan, rowSpan, rotation }) as SeatSlot);
  return seatRects(parseCols(cols), slots, 828, 374, 6);
}

function rounded(rects: { x: number; y: number; width: number; height: number }[]) {
  return rects.map((r) => [r.x, r.y, r.width, r.height].map((v) => Math.round(v * 1000) / 1000));
}

describe('facing', () => {
  it('lists the three ways with across first and as the default', () => {
    expect(FACINGS).toEqual(['across', 'outward', 'oneway']);
    expect(DEFAULT_FACING).toBe('across');
    expect(FACING_LABELS).toEqual({ across: 'Across', outward: 'Outward', oneway: 'One way' });
  });

  it('recognises a facing and turns anything else into across', () => {
    expect(FACINGS.every(isFacing)).toBe(true);
    expect(isFacing('out')).toBe(false);
    expect(normalizeFacing('outward')).toBe('outward');
    for (const junk of [undefined, null, '', 'out', 'one', 'table', 3, {}]) {
      expect(normalizeFacing(junk)).toBe('across');
    }
  });

  const saved: MatchState = {
    playerCount: 4,
    players: [],
    layout: 'table',
    startingLife: 40,
    currentStep: 'setup',
  };

  it('a match saved before Facing existed reads as across', () => {
    // What the apps wrote at cdd719e: no `facing` key at all
    const old = JSON.parse(JSON.stringify(saved)) as MatchState;
    expect('facing' in old).toBe(false);
    expect(getFacing(old)).toBe('across');
    expect(getFacing(null)).toBe('across');
    expect(getFacing(undefined)).toBe('across');
    expect(getFacing({ facing: 'sideways' as Facing })).toBe('across');
  });

  it('setFacing records the choice without mutating, and survives a save and load', () => {
    const outward = setFacing(saved, 'outward');
    expect(outward).toEqual({ ...saved, facing: 'outward' });
    expect(saved.facing).toBeUndefined();
    expect(getFacing(JSON.parse(JSON.stringify(outward)))).toBe('outward');
    expect(setFacing(outward, 'outward')).toBe(outward);
    expect(getFacing(setFacing(outward, 'oneway'))).toBe('oneway');
    // Choosing across on an old state writes the field
    expect(setFacing(saved, 'across')).toEqual({ ...saved, facing: 'across' });
  });
});

describe('seatGeometry: across is the live game as it is today', () => {
  it.each(COUNTS)('%i players: same slots, same cells, same turned row', (n) => {
    const today = TODAY[n];
    const geometry = seatGeometry(n, 'across');

    expect(geometry.playerCount).toBe(n);
    expect(geometry.facing).toBe('across');
    // Equal columns, one grid cell per slot
    expect(geometry.columns).toEqual(Array.from({ length: today.columns }, () => 1));
    expect(geometry.slots).toHaveLength(getTotalSlots(n));
    expect(geometry.slots.map((s) => s.position)).toEqual([...today.top, ...today.bottom]);

    geometry.slots.forEach((slot, i) => {
      // CSS grid auto-placement of the i-th child
      expect(slot.col).toBe((i % today.columns) + 1);
      expect(slot.row).toBe(Math.floor(i / today.columns) + 1);
      expect([slot.colSpan, slot.rowSpan]).toEqual([1, 1]);
      // nth-child rotation on web, isTopRow on mobile
      expect(slot.rotation).toBe(today.top.includes(slot.position) ? 180 : 0);
    });

    expect(seatsRotated(geometry, 180)).toEqual(today.top);
    expect(seatsRotated(geometry, 0)).toEqual(today.bottom);
    expect(seatsRotated(geometry, 90)).toEqual([]);
    expect(seatsRotated(geometry, -90)).toEqual([]);
  });

  it('written out in full', () => {
    expect(tuples(seatGeometry(2, 'across'))).toEqual([[1, 1, 1, 1, 180], [1, 2, 1, 1, 0]]);
    const twoByTwo = [[1, 1, 1, 1, 180], [2, 1, 1, 1, 180], [1, 2, 1, 1, 0], [2, 2, 1, 1, 0]];
    expect(tuples(seatGeometry(3, 'across'))).toEqual(twoByTwo);
    expect(tuples(seatGeometry(4, 'across'))).toEqual(twoByTwo);
    const threeByTwo = [
      [1, 1, 1, 1, 180], [2, 1, 1, 1, 180], [3, 1, 1, 1, 180],
      [1, 2, 1, 1, 0], [2, 2, 1, 1, 0], [3, 2, 1, 1, 0],
    ];
    expect(tuples(seatGeometry(5, 'across'))).toEqual(threeByTwo);
    expect(tuples(seatGeometry(6, 'across'))).toEqual(threeByTwo);
  });

  it('3 and 5 players keep their empty slot: the last one when seats are not chosen', () => {
    expect(seatGeometry(3, 'across').empty.map((s) => s.position)).toEqual([4]);
    expect(seatGeometry(5, 'across').empty.map((s) => s.position)).toEqual([6]);
    for (const n of [2, 4, 6]) expect(seatGeometry(n, 'across').empty).toEqual([]);
    // The empty slot is the bottom-right cell
    expect(seatGeometry(3, 'across').empty[0]).toEqual({ position: 4, col: 2, row: 2, colSpan: 1, rowSpan: 1, rotation: 0 });
    expect(seatGeometry(5, 'across').empty[0]).toEqual({ position: 6, col: 3, row: 2, colSpan: 1, rowSpan: 1, rotation: 0 });
  });

  it.each(COUNTS)('%i players: as flex it is the two rows mobile draws', (n) => {
    const today = TODAY[n];
    const geometry = seatGeometry(n, 'across');
    const bands = seatBands(geometry.columns, geometry.slots);
    expect(bands).toHaveLength(1);
    const [band] = bands;
    if (band.kind !== 'rows') throw new Error('expected rows');
    expect(band.far.map((c) => c.slot.position)).toEqual(today.top);
    expect(band.near.map((c) => c.slot.position)).toEqual(today.bottom);
    expect([...band.far, ...band.near].every((c) => c.weight === 1)).toBe(true);
  });

  it('is the default facing', () => {
    for (const n of COUNTS) {
      expect(seatGeometry(n)).toEqual(seatGeometry(n, 'across'));
      expect(seatGeometry(n, 'nonsense' as Facing)).toEqual(seatGeometry(n, 'across'));
    }
  });

  it('even tables are the mock\'s across tables too', () => {
    // The mock seats odd tables 1+2 and 2+3 with no spare slot; today's layout wins there
    for (const n of [2, 4, 6]) {
      const geometry = seatGeometry(n, 'across');
      expect(rounded(seatRects(geometry.columns, geometry.slots, 828, 374, 6))).toEqual(rounded(mockRects(n, 'across')));
      expect(geometry.slots.map((s) => s.rotation)).toEqual(mockSeats(n, 'across').list.map((s) => s[4]));
    }
  });
});

describe('seatGeometry: one way', () => {
  it.each(COUNTS)('%i players: the across grid with nobody turned', (n) => {
    const across = seatGeometry(n, 'across');
    const oneway = seatGeometry(n, 'oneway');
    expect(oneway.facing).toBe('oneway');
    expect(oneway.columns).toEqual(across.columns);
    expect(oneway.slots).toEqual(across.slots.map((slot) => ({ ...slot, rotation: 0 })));
    expect(oneway.empty.map((s) => s.position)).toEqual(across.empty.map((s) => s.position));
    expect(seatsRotated(oneway, 0)).toEqual(oneway.slots.map((s) => s.position));
    expect(seatsRotated(oneway, 180)).toEqual([]);
  });
});

describe('seatGeometry: outward follows the mock', () => {
  it.each(COUNTS)('%i players: the mock\'s columns, cells and rotations', (n) => {
    const mock = mockSeats(n, 'out');
    const geometry = seatGeometry(n, 'outward');
    expect(geometry.facing).toBe('outward');
    expect(geometry.columns).toEqual(parseCols(mock.cols));
    expect(tuples(geometry)).toEqual(mock.list);
    expect(geometry.slots.map((s) => s.position)).toEqual(mock.list.map((_, i) => i + 1));
    // Every slot is a seat
    expect(geometry.slots).toHaveLength(n);
    expect(geometry.empty).toEqual([]);
  });

  it('written out in full', () => {
    expect(seatGeometry(2, 'outward')).toMatchObject({ columns: [1, 1] });
    expect(tuples(seatGeometry(2, 'outward'))).toEqual([[1, 1, 1, 2, 90], [2, 1, 1, 2, -90]]);

    expect(seatGeometry(3, 'outward').columns).toEqual([0.75, 1]);
    expect(tuples(seatGeometry(3, 'outward'))).toEqual([[1, 1, 1, 2, 90], [2, 1, 1, 1, 180], [2, 2, 1, 1, 0]]);

    expect(seatGeometry(4, 'outward').columns).toEqual([0.8, 1, 0.8]);
    expect(tuples(seatGeometry(4, 'outward'))).toEqual([
      [1, 1, 1, 2, 90], [2, 1, 1, 1, 180], [2, 2, 1, 1, 0], [3, 1, 1, 2, -90],
    ]);

    expect(seatGeometry(5, 'outward').columns).toEqual([0.8, 1, 1, 0.8]);
    expect(tuples(seatGeometry(5, 'outward'))).toEqual([
      [1, 1, 1, 2, 90], [2, 1, 1, 1, 180], [3, 1, 1, 1, 180], [2, 2, 2, 1, 0], [4, 1, 1, 2, -90],
    ]);

    expect(seatGeometry(6, 'outward').columns).toEqual([1.6, 1, 1, 1, 1, 1.6]);
    expect(tuples(seatGeometry(6, 'outward'))).toEqual([
      [1, 1, 1, 2, 90], [2, 1, 2, 1, 180], [4, 1, 2, 1, 180], [2, 2, 2, 1, 0], [4, 2, 2, 1, 0], [6, 1, 1, 2, -90],
    ]);
  });

  it('the ends face the short sides and everyone between sits top or bottom', () => {
    expect(seatsRotated(seatGeometry(2, 'outward'), 90)).toEqual([1]);
    expect(seatsRotated(seatGeometry(2, 'outward'), -90)).toEqual([2]);
    for (const n of [4, 5, 6]) {
      const geometry = seatGeometry(n, 'outward');
      expect(seatsRotated(geometry, 90)).toEqual([1]);
      expect(seatsRotated(geometry, -90)).toEqual([n]);
      const between = geometry.slots.slice(1, -1);
      expect(between.every((s) => s.rowSpan === 1 && (s.row === 1 ? s.rotation === 180 : s.rotation === 0))).toBe(true);
      // End seats run the full height
      expect([geometry.slots[0].rowSpan, geometry.slots[n - 1].rowSpan]).toEqual([2, 2]);
    }
    // Three: one end, one top, one bottom
    expect(seatsRotated(seatGeometry(3, 'outward'), 90)).toEqual([1]);
    expect(seatsRotated(seatGeometry(3, 'outward'), 180)).toEqual([2]);
    expect(seatsRotated(seatGeometry(3, 'outward'), 0)).toEqual([3]);
    expect(seatsRotated(seatGeometry(3, 'outward'), -90)).toEqual([]);
  });

  it.each(COUNTS)('%i players: draws the boxes the mock draws', (n) => {
    const geometry = seatGeometry(n, 'outward');
    expect(rounded(seatRects(geometry.columns, geometry.slots, 828, 374, 6))).toEqual(rounded(mockRects(n, 'out')));
  });
});

describe('every table', () => {
  const all = COUNTS.flatMap((n) => FACINGS.map((f) => seatGeometry(n, f)));

  it('fills the two-row grid exactly: no overlap, no hole', () => {
    for (const geometry of all) {
      const cells = new Map<string, number>();
      for (const slot of geometry.slots) {
        for (let c = slot.col; c < slot.col + slot.colSpan; c++) {
          for (let r = slot.row; r < slot.row + slot.rowSpan; r++) {
            const key = `${c},${r}`;
            expect(cells.has(key), `${geometry.playerCount} ${geometry.facing}: cell ${key} used twice`).toBe(false);
            cells.set(key, slot.position);
          }
        }
      }
      expect(cells.size).toBe(geometry.columns.length * 2);
    }
  });

  it('numbers its slots 1..n in order and seats every player', () => {
    for (const geometry of all) {
      expect(geometry.slots.map((s) => s.position)).toEqual(geometry.slots.map((_, i) => i + 1));
      expect(geometry.slots.length).toBeGreaterThanOrEqual(geometry.playerCount);
      expect(geometry.empty).toEqual(geometry.slots.slice(geometry.playerCount));
      expect(seatSlotCount(geometry.playerCount, geometry.facing)).toBe(geometry.slots.length);
    }
  });

  it('seat assignment gets the old slot count unless facing outward', () => {
    for (const n of COUNTS) {
      expect(seatSlotCount(n)).toBe(getTotalSlots(n));
      expect(seatSlotCount(n, 'across')).toBe(getTotalSlots(n));
      expect(seatSlotCount(n, 'oneway')).toBe(getTotalSlots(n));
      expect(seatSlotCount(n, 'outward')).toBe(n);
    }
  });

  it('pulls a player count outside 2-6 into range', () => {
    expect(seatGeometry(1, 'across')).toEqual(seatGeometry(2, 'across'));
    expect(seatGeometry(0, 'outward')).toEqual(seatGeometry(2, 'outward'));
    expect(seatGeometry(9, 'outward')).toEqual(seatGeometry(6, 'outward'));
    expect(seatGeometry(NaN, 'oneway')).toEqual(seatGeometry(2, 'oneway'));
    expect(seatGeometry(4.4, 'across')).toEqual(seatGeometry(4, 'across'));
  });
});

describe('helpers', () => {
  it('seatRotation finds a seat\'s turn, 0 for a slot the table does not have', () => {
    const outward = seatGeometry(6, 'outward');
    expect([1, 2, 3, 4, 5, 6].map((p) => seatRotation(outward, p))).toEqual([90, 180, 180, 0, 0, -90]);
    expect(seatRotation(outward, 7)).toBe(0);
    // Mobile's isTopRow(position, playerCount) at cdd719e
    for (const n of COUNTS) {
      const across = seatGeometry(n, 'across');
      const perRow = n === 2 ? 1 : n <= 4 ? 2 : 3;
      for (const slot of across.slots) {
        expect(seatRotation(across, slot.position) === 180).toBe(slot.position <= perRow);
      }
    }
  });

  it('isSideways is true for the short-side seats only', () => {
    expect([0, 180, 90, -90].map((r) => isSideways(r as 0 | 180 | 90 | -90))).toEqual([false, false, true, true]);
  });

  it('gives CSS grid its strings', () => {
    expect(seatGridColumns(seatGeometry(4, 'across'))).toBe('1fr 1fr');
    expect(seatGridColumns(seatGeometry(2, 'across'))).toBe('1fr');
    expect(seatGridColumns(seatGeometry(3, 'outward'))).toBe('0.75fr 1fr');
    expect(seatGridColumns(seatGeometry(6, 'outward'))).toBe('1.6fr 1fr 1fr 1fr 1fr 1.6fr');
    const five = seatGeometry(5, 'outward');
    expect(seatGridArea(five.slots[0])).toEqual({ gridColumn: '1 / span 1', gridRow: '1 / span 2' });
    expect(seatGridArea(five.slots[3])).toEqual({ gridColumn: '2 / span 2', gridRow: '2 / span 1' });
  });

  it('seatBands cuts an outward table into end seats and a middle block', () => {
    const five = seatGeometry(5, 'outward');
    const bands = seatBands(five.columns, five.slots);
    expect(bands.map((b) => [b.kind, b.weight])).toEqual([['seat', 0.8], ['rows', 2], ['seat', 0.8]]);
    const [left, middle, right] = bands;
    if (left.kind !== 'seat' || middle.kind !== 'rows' || right.kind !== 'seat') throw new Error('unexpected bands');
    expect(left.slot.position).toBe(1);
    expect(right.slot.position).toBe(5);
    expect(middle.far.map((c) => [c.slot.position, c.weight])).toEqual([[2, 1], [3, 1]]);
    expect(middle.near.map((c) => [c.slot.position, c.weight])).toEqual([[4, 2]]);

    const six = seatGeometry(6, 'outward');
    expect(seatBands(six.columns, six.slots).map((b) => [b.kind, b.weight])).toEqual([['seat', 1.6], ['rows', 4], ['seat', 1.6]]);

    const three = seatGeometry(3, 'outward');
    const [end, rest] = seatBands(three.columns, three.slots);
    expect([end.kind, end.weight, rest.kind, rest.weight]).toEqual(['seat', 0.75, 'rows', 1]);

    const two = seatGeometry(2, 'outward');
    expect(seatBands(two.columns, two.slots).map((b) => b.kind)).toEqual(['seat', 'seat']);
  });

  it('seatBands covers every slot once, whatever the table', () => {
    for (const n of COUNTS) {
      for (const facing of FACINGS) {
        const geometry = seatGeometry(n, facing);
        const seen = seatBands(geometry.columns, geometry.slots).flatMap((band) =>
          band.kind === 'seat' ? [band.slot.position] : [...band.far, ...band.near].map((c) => c.slot.position),
        );
        expect(seen.sort((a, b) => a - b)).toEqual(geometry.slots.map((s) => s.position));
        const total = geometry.columns.reduce((a, b) => a + b, 0);
        const banded = seatBands(geometry.columns, geometry.slots).reduce((a, b) => a + b.weight, 0);
        expect(banded).toBeCloseTo(total, 10);
      }
    }
  });

  it('seatRects lays the grid out the way CSS does', () => {
    // 2x2 with a 12px gap in 412x212: two 200px columns, two 100px rows
    const four = seatGeometry(4, 'across');
    expect(seatRects(four.columns, four.slots, 412, 212, 12)).toEqual([
      { x: 0, y: 0, width: 200, height: 100 },
      { x: 212, y: 0, width: 200, height: 100 },
      { x: 0, y: 112, width: 200, height: 100 },
      { x: 212, y: 112, width: 200, height: 100 },
    ]);
    // Outward 5: fr unit = (380 - 3*10) / 3.6
    const five = seatGeometry(5, 'outward');
    const unit = 350 / 3.6;
    const rects = seatRects(five.columns, five.slots, 380, 210, 10);
    expect(rects[0]).toMatchObject({ x: 0, y: 0, height: 210 });
    expect(rects[0].width).toBeCloseTo(0.8 * unit, 10);
    expect(rects[1].x).toBeCloseTo(0.8 * unit + 10, 10);
    expect(rects[1]).toMatchObject({ y: 0, height: 100 });
    expect(rects[1].width).toBeCloseTo(unit, 10);
    // The bottom seat spans two columns and the gap between them
    expect(rects[3].width).toBeCloseTo(2 * unit + 10, 10);
    expect(rects[3]).toMatchObject({ y: 110, height: 100 });
    expect(rects[4].x + rects[4].width).toBeCloseTo(380, 10);
    // No gap by default
    expect(seatRects([1, 1], four.slots, 100, 100)[3]).toEqual({ x: 50, y: 50, width: 50, height: 50 });
  });
});

describe('placeSeats', () => {
  it('without positions seats players 1..n and leaves the spare slot empty', () => {
    expect(placeSeats(seatGeometry(3, 'across')).map((s) => s.occupant)).toEqual([1, 2, 3, null]);
    expect(placeSeats(seatGeometry(5, 'across')).map((s) => s.occupant)).toEqual([1, 2, 3, 4, 5, null]);
    expect(placeSeats(seatGeometry(4, 'outward')).map((s) => s.occupant)).toEqual([1, 2, 3, 4]);
  });

  it('keeps every player in the slot they chose, as the live game does today', () => {
    // ActiveGame at cdd719e: slot k shows the player whose position is k, else a blank
    const three = seatGeometry(3, 'across');
    const placed = placeSeats(three, [4, 1, 2]);
    expect(placed.map((s) => s.occupant)).toEqual([1, 2, null, 4]);
    expect(placed.map(({ occupant, ...slot }) => slot)).toEqual(three.slots);
    expect(placeSeats(seatGeometry(5, 'across'), [1, 3, 4, 5, 6]).map((s) => s.occupant)).toEqual([1, null, 3, 4, 5, 6]);
    // A player already knocked out of the list leaves their slot blank
    expect(placeSeats(seatGeometry(4, 'oneway'), [2, 3]).map((s) => s.occupant)).toEqual([null, 2, 3, null]);
  });

  it('reseats in position order when a position has no slot at this facing', () => {
    // Seats chosen facing across (4 slots for 3 players), then drawn facing outward (3 slots)
    const outward = seatGeometry(3, 'outward');
    const placed = placeSeats(outward, [1, 2, 4]);
    expect(placed.map((s) => [s.position, s.occupant, s.rotation])).toEqual([[1, 1, 90], [2, 2, 180], [3, 4, 0]]);
    expect(placeSeats(seatGeometry(5, 'outward'), [1, 2, 3, 5, 6]).map((s) => s.occupant)).toEqual([1, 2, 3, 5, 6]);
  });

  it('flows through seatBands with its occupants', () => {
    const geometry = seatGeometry(3, 'across');
    const [band] = seatBands(geometry.columns, placeSeats(geometry, [1, 2, 4]));
    if (band.kind !== 'rows') throw new Error('expected rows');
    expect(band.near.map((c) => c.slot.occupant)).toEqual([null, 4]);
  });
});
