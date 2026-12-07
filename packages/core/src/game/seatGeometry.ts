/**
 * Where every seat sits and which way it faces, for the New game preview and
 * the live game on both platforms.
 *
 * The phone lies in the middle of the table in landscape. The table is always
 * a grid of two equal rows; `columns` are the column weights left to right.
 * Each slot names its top-left cell (`col`, `row`, both 1-based), how many
 * cells it covers (`colSpan`, `rowSpan`) and how far its content is turned
 * (`rotation`, degrees clockwise, exactly what CSS `rotate()` takes):
 *
 *     0    reads from the near long side (bottom of the screen)
 *     180  reads from the far long side (top)
 *     90   reads from the left short side
 *     -90  reads from the right short side
 *
 * CSS grid:
 *     container  display: grid;
 *                grid-template-columns: seatGridColumns(geometry);   // "0.8fr 1fr 0.8fr"
 *                grid-template-rows: 1fr 1fr;
 *     each slot  seatGridArea(slot)   // { gridColumn: "2 / span 1", gridRow: "1 / span 1" }
 *                content: transform: rotate(${slot.rotation}deg)
 *
 * Flex (React Native has no grid): seatBands(geometry.columns, slots) cuts the
 * table into bands left to right. Lay the bands out in a row with
 * `flex: band.weight`. A 'seat' band is one full-height seat. A 'rows' band is
 * a column of two `flex: 1` rows, each a row of its cells with
 * `flex: cell.weight`. For 'across' and 'oneway' that is one 'rows' band: the
 * two flex rows the tracker has always used.
 *
 * Flex shares the gaps out a little differently from grid once a seat spans
 * columns (facing outward with 5 or 6). seatRects() gives each slot's exact
 * box as CSS grid would draw it, for absolute layout.
 *
 * A seat turned 90 or -90 is drawn sideways: size its content to the slot's
 * height by its width, then rotate it about the centre.
 */
import type { Facing } from '../types/game';
import { DEFAULT_FACING, normalizeFacing } from './facing';

/** Degrees clockwise, as CSS rotate() uses them */
export type SeatRotation = 0 | 90 | 180 | -90;

export interface SeatSlot {
  /** 1-based seat number: what PlayerSlot.position and playerStates are keyed by */
  position: number;
  /** 1-based column of the slot's left edge */
  col: number;
  /** 1 = far row (top of the screen), 2 = near row */
  row: 1 | 2;
  colSpan: number;
  rowSpan: 1 | 2;
  rotation: SeatRotation;
}

export interface SeatGeometry {
  playerCount: number;
  facing: Facing;
  /** Column weights, left to right (CSS `fr`, flex weights). The two rows are equal. */
  columns: number[];
  /** Every slot of the table in position order: `slots[i].position === i + 1` */
  slots: SeatSlot[];
  /**
   * Slots left over once players sit in positions 1..playerCount: the blank
   * corner of a 3- or 5-player table when facing across or one way. Players
   * who choose their seats may leave a different slot free; placeSeats() works
   * that out for a real table.
   */
  empty: SeatSlot[];
}

export const MIN_SEATS = 2;
export const MAX_SEATS = 6;

function clampSeats(playerCount: number): number {
  return Math.min(MAX_SEATS, Math.max(MIN_SEATS, Math.round(playerCount) || MIN_SEATS));
}

/**
 * Two rows of single cells: the layout the live game has always had. 2 players
 * sit one above the other; 3-4 get 2x2 and 5-6 get 3x2, so odd tables carry a
 * spare slot. Positions run along the far row, then the near row.
 */
function rowsGeometry(seats: number, farRotation: SeatRotation): Pick<SeatGeometry, 'columns' | 'slots'> {
  const perRow = seats === 2 ? 1 : seats <= 4 ? 2 : 3;
  const slots: SeatSlot[] = [];
  for (let i = 0; i < perRow * 2; i++) {
    const far = i < perRow;
    slots.push({
      position: i + 1,
      col: (i % perRow) + 1,
      row: far ? 1 : 2,
      colSpan: 1,
      rowSpan: 1,
      rotation: far ? farRotation : 0,
    });
  }
  return { columns: Array.from({ length: perRow }, () => 1), slots };
}

/**
 * The ends turn to face the short sides; whoever is left sits along the long
 * sides between them. Ported from seats(n, 'out') in the design's
 * screens/setup.html. Positions run left end, far row, near row, right end.
 * No spare slot at any size.
 */
function outwardGeometry(seats: number): Pick<SeatGeometry, 'columns' | 'slots'> {
  const left: SeatSlot = { position: 1, col: 1, row: 1, colSpan: 1, rowSpan: 2, rotation: 90 };
  if (seats === 2) {
    return {
      columns: [1, 1],
      slots: [left, { position: 2, col: 2, row: 1, colSpan: 1, rowSpan: 2, rotation: -90 }],
    };
  }
  if (seats === 3) {
    return {
      columns: [0.75, 1],
      slots: [
        left,
        { position: 2, col: 2, row: 1, colSpan: 1, rowSpan: 1, rotation: 180 },
        { position: 3, col: 2, row: 2, colSpan: 1, rowSpan: 1, rotation: 0 },
      ],
    };
  }
  const between = seats - 2;
  const near = Math.floor(between / 2);
  const far = between - near;
  // Enough columns that both rows divide evenly (5 players: 2 far over 1 near)
  const span = far * near;
  const slots: SeatSlot[] = [left];
  for (let i = 0; i < far; i++) {
    slots.push({ position: slots.length + 1, col: 2 + i * (span / far), row: 1, colSpan: span / far, rowSpan: 1, rotation: 180 });
  }
  for (let i = 0; i < near; i++) {
    slots.push({ position: slots.length + 1, col: 2 + i * (span / near), row: 2, colSpan: span / near, rowSpan: 1, rotation: 0 });
  }
  slots.push({ position: slots.length + 1, col: 2 + span, row: 1, colSpan: 1, rowSpan: 2, rotation: -90 });
  const end = (span / far) * 0.8;
  return { columns: [end, ...Array.from({ length: span }, () => 1), end], slots };
}

/**
 * The table for a player count (2-6; anything else is pulled into that range)
 * and a facing.
 *
 * - 'across' is the live game as it has always been, slot for slot.
 * - 'oneway' is the same grid with nobody turned.
 * - 'outward' turns the end seats to the short sides.
 */
export function seatGeometry(playerCount: number, facing: Facing = DEFAULT_FACING): SeatGeometry {
  const seats = clampSeats(playerCount);
  const way = normalizeFacing(facing);
  const { columns, slots } =
    way === 'outward' ? outwardGeometry(seats) : rowsGeometry(seats, way === 'oneway' ? 0 : 180);
  return { playerCount: seats, facing: way, columns, slots, empty: slots.slice(seats) };
}

/**
 * How many slots the table has: what seat assignment lays out. Facing across
 * or one way this is getTotalSlots(playerCount); facing outward every slot is
 * a seat.
 */
export function seatSlotCount(playerCount: number, facing: Facing = DEFAULT_FACING): number {
  return seatGeometry(playerCount, facing).slots.length;
}

/** Positions of the slots turned a given way, in position order */
export function seatsRotated(geometry: Pick<SeatGeometry, 'slots'>, rotation: SeatRotation): number[] {
  return geometry.slots.filter((slot) => slot.rotation === rotation).map((slot) => slot.position);
}

/** How far the seat at `position` is turned; 0 when the table has no such slot */
export function seatRotation(geometry: Pick<SeatGeometry, 'slots'>, position: number): SeatRotation {
  return geometry.slots.find((slot) => slot.position === position)?.rotation ?? 0;
}

/** True for a seat facing a short side (90 or -90): its content is drawn sideways */
export function isSideways(rotation: SeatRotation): boolean {
  return rotation === 90 || rotation === -90;
}

export interface PlacedSeat extends SeatSlot {
  /** Position of the player sitting in this slot; null when the slot is empty */
  occupant: number | null;
}

/**
 * Every slot of the table, in slot order, with who sits there.
 *
 * `positions` are the positions of the players at the table (default
 * 1..playerCount). When each of them is a slot of this table they sit in
 * their own slot, which is always the case for a table set up with this
 * facing. When they are not (seats chosen on a 3-player table facing across
 * can include position 4, and the same players facing outward have three
 * slots), players take the slots in position order instead, so a change of
 * facing never leaves anyone without a seat.
 */
export function placeSeats(geometry: SeatGeometry, positions?: readonly number[]): PlacedSeat[] {
  const { slots } = geometry;
  const players = positions
    ? [...new Set(positions)].sort((a, b) => a - b)
    : slots.slice(0, geometry.playerCount).map((slot) => slot.position);
  const ownSlots = players.every((position) => slots.some((slot) => slot.position === position));
  if (ownSlots) {
    return slots.map((slot) => ({ ...slot, occupant: players.includes(slot.position) ? slot.position : null }));
  }
  return slots.map((slot, i) => ({ ...slot, occupant: players[i] ?? null }));
}

export interface SeatBandCell<S extends SeatSlot = SeatSlot> {
  /** Flex weight within its row */
  weight: number;
  slot: S;
}

export type SeatBand<S extends SeatSlot = SeatSlot> =
  /** One seat as tall as the table */
  | { kind: 'seat'; weight: number; slot: S }
  /** Two rows of seats, far row over near row */
  | { kind: 'rows'; weight: number; far: SeatBandCell<S>[]; near: SeatBandCell<S>[] };

/**
 * The table as flex boxes, left to right (see the note at the top of this
 * file). Pass `geometry.slots`, or the result of placeSeats() to keep each
 * slot's occupant.
 */
export function seatBands<S extends SeatSlot>(columns: readonly number[], slots: readonly S[]): SeatBand<S>[] {
  const weightOf = (col: number, colSpan: number) =>
    columns.slice(col - 1, col - 1 + colSpan).reduce((sum, weight) => sum + weight, 0);
  const cells = (row: 1 | 2, from: number, to: number): SeatBandCell<S>[] =>
    slots
      .filter((slot) => slot.rowSpan === 1 && slot.row === row && slot.col >= from && slot.col < to)
      .sort((a, b) => a.col - b.col)
      .map((slot) => ({ weight: weightOf(slot.col, slot.colSpan), slot }));

  const bands: SeatBand<S>[] = [];
  let col = 1;
  while (col <= columns.length) {
    const tall = slots.find((slot) => slot.rowSpan === 2 && slot.col === col);
    if (tall) {
      bands.push({ kind: 'seat', weight: weightOf(col, tall.colSpan), slot: tall });
      col += tall.colSpan;
      continue;
    }
    // Run of columns up to the next full-height seat
    let end = col;
    while (end <= columns.length && !slots.some((slot) => slot.rowSpan === 2 && slot.col === end)) end++;
    bands.push({ kind: 'rows', weight: weightOf(col, end - col), far: cells(1, col, end), near: cells(2, col, end) });
    col = end;
  }
  return bands;
}

/** `grid-template-columns` for the table: "0.8fr 1fr 1fr 0.8fr" */
export function seatGridColumns(geometry: Pick<SeatGeometry, 'columns'>): string {
  return geometry.columns.map((weight) => `${weight}fr`).join(' ');
}

/** `grid-column` and `grid-row` for a slot */
export function seatGridArea(slot: SeatSlot): { gridColumn: string; gridRow: string } {
  return {
    gridColumn: `${slot.col} / span ${slot.colSpan}`,
    gridRow: `${slot.row} / span ${slot.rowSpan}`,
  };
}

export interface SeatRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Each slot's box inside a table `width` by `height` with `gap` between
 * cells, in the order given: the boxes CSS grid draws from the same geometry.
 */
export function seatRects(
  columns: readonly number[],
  slots: readonly SeatSlot[],
  width: number,
  height: number,
  gap = 0,
): SeatRect[] {
  const total = columns.reduce((sum, weight) => sum + weight, 0);
  const unit = total > 0 ? Math.max(0, width - gap * (columns.length - 1)) / total : 0;
  const lefts: number[] = [];
  let x = 0;
  for (const weight of columns) {
    lefts.push(x);
    x += weight * unit + gap;
  }
  const rowHeight = Math.max(0, height - gap) / 2;
  return slots.map((slot) => {
    const last = slot.col - 1 + slot.colSpan - 1;
    return {
      x: lefts[slot.col - 1],
      y: (slot.row - 1) * (rowHeight + gap),
      width: lefts[last] + columns[last] * unit - lefts[slot.col - 1],
      height: slot.rowSpan === 2 ? height : rowHeight,
    };
  });
}

/**
 * `grid-template-columns` with tracks that keep to their share whatever sits
 * in them: "minmax(0, 0.8fr) minmax(0, 1fr) minmax(0, 0.8fr)". A sideways seat
 * is as wide as the table is tall, and a plain `fr` track would grow to fit it.
 */
export function seatGridTracks(geometry: Pick<SeatGeometry, 'columns'>): string {
  return geometry.columns.map((weight) => `minmax(0, ${weight}fr)`).join(' ');
}

/**
 * A slot's box as CSS lengths, given the table's inner width and height and
 * the gap between cells as CSS values ("100cqw", "100cqh", "12px" or a var()).
 * A sideways seat is sized the other way round and then turned:
 *     width: box.height; height: box.width; rotate: 90deg
 */
export function seatCssBox(
  geometry: Pick<SeatGeometry, 'columns'>,
  slot: SeatSlot,
  table: { width: string; height: string; gap: string },
): { width: string; height: string } {
  const { columns } = geometry;
  const total = columns.reduce((sum, weight) => sum + weight, 0);
  const span = columns.slice(slot.col - 1, slot.col - 1 + slot.colSpan).reduce((sum, weight) => sum + weight, 0);
  const share = total > 0 ? span / total : 0;
  const gaps = (count: number) => (count === 1 ? table.gap : `${table.gap} * ${count}`);
  const between = columns.length - 1;
  const inside = slot.colSpan - 1;
  const free = between > 0 ? `(${table.width} - ${gaps(between)})` : table.width;
  const width = `calc(${free} * ${share}${inside > 0 ? ` + ${gaps(inside)}` : ''})`;
  const height = slot.rowSpan === 2 ? table.height : `calc((${table.height} - ${table.gap}) / 2)`;
  return { width, height };
}

/**
 * Where the middle of the table (the phone's centre menu) meets a seat, as
 * the player sitting there sees their own panel: `y` 'top' is the edge away
 * from them, `x` runs from their own left.
 */
export interface SeatHub {
  x: 'left' | 'center' | 'right';
  y: 'top' | 'middle' | 'bottom';
}

/**
 * The spot on a seat's panel that the middle of the table touches, or null
 * for a seat that does not reach the middle (the end seats of an outward
 * table of four or more, the corner seats of a table of five or six).
 * Whatever a panel draws there sits under the centre menu.
 */
export function seatHub(geometry: Pick<SeatGeometry, 'columns'>, slot: SeatSlot): SeatHub | null {
  const { columns } = geometry;
  const total = columns.reduce((sum, weight) => sum + weight, 0);
  const left = columns.slice(0, slot.col - 1).reduce((sum, weight) => sum + weight, 0);
  const width = columns.slice(slot.col - 1, slot.col - 1 + slot.colSpan).reduce((sum, weight) => sum + weight, 0);
  if (width <= 0) return null;
  // The middle of the table inside the slot's cell: 0..1 across from the cell's left, 0..1 down from its top
  const across = (total / 2 - left) / width;
  const down = (1 - (slot.row - 1)) / slot.rowSpan;
  const EDGE = 1e-9;
  if (across < -EDGE || across > 1 + EDGE || down < -EDGE || down > 1 + EDGE) return null;
  // The same point from the player's side of the panel
  const [x, y] =
    slot.rotation === 180 ? [1 - across, 1 - down]
    : slot.rotation === 90 ? [down, 1 - across]
    : slot.rotation === -90 ? [1 - down, across]
    : [across, down];
  return {
    x: x < 1 / 3 ? 'left' : x > 2 / 3 ? 'right' : 'center',
    y: y < 1 / 3 ? 'top' : y > 2 / 3 ? 'bottom' : 'middle',
  };
}

/**
 * A movement across the screen (`dx` to the right, `dy` down) as the player
 * in a seat turned `rotation` sees it: `x` to their own right, `y` toward
 * them. A swipe is sideways for a player when |x| beats |y|.
 */
export function seatFrameDelta(dx: number, dy: number, rotation: SeatRotation): { x: number; y: number } {
  const flip = (value: number) => (value === 0 ? 0 : -value);
  if (rotation === 180) return { x: flip(dx), y: flip(dy) };
  if (rotation === 90) return { x: dy, y: flip(dx) };
  if (rotation === -90) return { x: flip(dy), y: dx };
  return { x: dx, y: dy };
}
