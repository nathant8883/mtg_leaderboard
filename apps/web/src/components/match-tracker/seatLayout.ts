import type { CSSProperties } from 'react';
import {
  isSideways,
  placeSeats,
  seatCssBox,
  seatGeometry,
  seatGridArea,
  seatGridTracks,
  seatHub,
  type Facing,
  type PlacedSeat,
  type SeatGeometry,
  type SeatHub,
  type SeatRotation,
  type SeatSlot,
} from '@podpal/core';

/**
 * The table for the facings that turn seats as one piece (outward and one way).
 *
 * Facing across is not laid out here: it keeps the grid and the per-seat
 * rotation rules it has always had in index.css (`.layout-table.players-N`),
 * so `seatTable` returns null for it and callers fall through to that path.
 */
export interface SeatTable {
  geometry: SeatGeometry;
  /** Class and inline style for `.players-grid` */
  className: string;
  style: CSSProperties;
  /**
   * Every position to render, ascending: each child of the grid is the seat
   * at that position (or a blank), so `:nth-child` colours stay with the seat.
   */
  positions: number[];
  /** The slot the player at `position` is drawn in */
  seatOf: (position: number) => PlacedSeat | undefined;
}

/** The lengths `.players-grid.facing-grid` gives its seats (index.css) */
const TABLE = { width: '100cqw', height: '100cqh', gap: 'var(--seat-gap)' };

export function seatTable(playerCount: number, facing: Facing, seated: readonly number[]): SeatTable | null {
  if (facing === 'across') return null;
  const geometry = seatGeometry(playerCount, facing);
  const placed = placeSeats(geometry, seated);
  const bySeated = new Map<number, PlacedSeat>();
  for (const seat of placed) {
    if (seat.occupant !== null) bySeated.set(seat.occupant, seat);
  }
  const last = Math.max(geometry.slots.length, ...seated);
  return {
    geometry,
    className: `players-grid facing-grid facing-${facing}`,
    style: { gridTemplateColumns: seatGridTracks(geometry) },
    positions: Array.from({ length: last }, (_, i) => i + 1),
    seatOf: (position) => bySeated.get(position),
  };
}

/** Where the centre menu meets this seat, from the player's side of the panel */
export function hubOf(table: SeatTable, seat: PlacedSeat): SeatHub | null {
  return seatHub(table.geometry, seat);
}

/**
 * Class and inline style that place one seat's panel in the grid and turn it.
 * A sideways seat is sized the other way round (as wide as its slot is tall)
 * and then turned, so its content is laid out along the panel's long side.
 */
export function seatPanel(table: SeatTable, seat: PlacedSeat): { className: string; style: CSSProperties } {
  const hub = hubOf(table, seat);
  const sideways = isSideways(seat.rotation);
  const box = sideways ? seatCssBox(table.geometry, seat, TABLE) : null;
  return {
    className: `seat${sideways ? ' seat-sideways' : ''}${hub ? ` seat-hub-${hub.y}-${hub.x}` : ''}`,
    style: {
      ...seatGridArea(seat),
      ...(box ? { width: box.height, height: box.width } : null),
      ['--seat-turn' as string]: `${seat.rotation}deg`,
    },
  };
}

/**
 * One seat of seat assignment: its place in the table and how far it is turned, at any facing
 * (across included, which seat assignment lays out from the geometry like the others).
 * The table is `.play-table` (styles/play.css), a size container whose gap is --seat-gap.
 * A sideways seat is sized the other way round and then turned, as in `seatPanel`.
 */
export function seatTile(geometry: SeatGeometry, slot: SeatSlot): CSSProperties {
  const box = isSideways(slot.rotation) ? seatCssBox(geometry, slot, TABLE) : null;
  return {
    ...seatGridArea(slot),
    ...(box ? { width: box.height, height: box.width, placeSelf: 'center' } : null),
    rotate: `${slot.rotation}deg`,
  };
}

/**
 * A full-screen step (player picker, deck picker, guest name) turned to face
 * the seat it is for. `host` goes on the fixed full-screen element, `content`
 * on the element inside it that holds everything.
 */
export function seatScreen(rotation: SeatRotation): {
  host: string;
  content: { className: string; style?: CSSProperties };
} {
  if (isSideways(rotation)) {
    return {
      host: 'play-turn-host',
      content: { className: 'play-turn-sideways', style: { ['--seat-turn' as string]: `${rotation}deg` } },
    };
  }
  // The far side: the whole screen upside down, as it has always been
  return { host: '', content: { className: '', style: rotation === 180 ? { transform: 'rotate(180deg)' } : undefined } };
}
