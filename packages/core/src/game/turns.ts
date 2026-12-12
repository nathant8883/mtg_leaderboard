/**
 * Turn timers: a chess clock for the live game, counting up. One seat's clock runs at a time;
 * passing the turn banks its time and starts the next seat's, clockwise round the table from
 * whoever went first, skipping players who are out. Times are kept as timestamps, so a clock
 * keeps running while the app is away and a saved game picks it up again.
 */
import type { Facing } from '../types/game';
import { placeSeats, seatGeometry, type SeatGeometry } from './seatGeometry';

export interface TurnClock {
  /** The clocks are running */
  on: boolean;
  /** Seat positions clockwise round the table */
  order: number[];
  /** Whose turn it is */
  active: number | null;
  /** When the running turn's clock started (ms), null while the clocks are off */
  since: number | null;
  /** Time banked on each seat's turns (ms), keyed by position */
  spent: Record<number, number>;
  /** Turns each seat has started, keyed by position */
  turns: Record<number, number>;
}

/**
 * The players' positions clockwise round the table as you look down on the phone: along the
 * far row left to right, down the right end, back along the near row and up the left end
 * (where the list starts doesn't matter: turns start with whoever went first).
 * `occupied` maps each slot's position to the player sitting there (placeSeats()); without
 * it the players sit in their own slots.
 */
export function turnOrder(geometry: SeatGeometry, players: readonly number[], occupied?: ReadonlyMap<number, number>): number[] {
  const total = geometry.columns.reduce((sum, w) => sum + w, 0);
  const left = (col: number) => geometry.columns.slice(0, col - 1).reduce((sum, w) => sum + w, 0);
  const seats = geometry.slots.flatMap((slot) => {
    const player = occupied ? occupied.get(slot.position) : slot.position;
    if (player == null || !players.includes(player)) return [];
    const width = geometry.columns.slice(slot.col - 1, slot.col - 1 + slot.colSpan).reduce((sum, w) => sum + w, 0);
    const x = (left(slot.col) + width / 2) / total - 0.5;
    const y = (slot.row - 1 + slot.rowSpan / 2) / 2 - 0.5;
    // Screen y runs down, so a growing angle goes clockwise
    return [{ player, angle: Math.atan2(y, x) }];
  });
  return seats.sort((a, b) => a.angle - b.angle).map((seat) => seat.player);
}

/** Seconds on a seat's clock: the running turn's, and their total. */
export function turnTime(clock: TurnClock, position: number, now: number): { turn: number | null; total: number } {
  const running = clock.active === position && clock.since != null ? Math.max(0, now - clock.since) : 0;
  return {
    turn: clock.active === position ? Math.floor(running / 1000) : null,
    total: Math.floor(((clock.spent[position] ?? 0) + running) / 1000),
  };
}

/** A clock as m:ss, or h:mm:ss from an hour */
export function formatTurnTime(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/** The running turn's time put in its seat's bank. */
export function bankTurn(clock: TurnClock, now: number): TurnClock {
  if (clock.active == null || clock.since == null) return clock;
  return {
    ...clock,
    spent: { ...clock.spent, [clock.active]: (clock.spent[clock.active] ?? 0) + Math.max(0, now - clock.since) },
    since: now,
  };
}

/** The next seat after `from` that is still in, clockwise; `from` itself when nobody else is. */
export function nextTurn(order: readonly number[], from: number, isOut: (position: number) => boolean): number {
  const at = order.indexOf(from);
  for (let step = 1; step <= order.length; step++) {
    const position = order[(at + step) % order.length];
    if (!isOut(position)) return position;
  }
  return from;
}

/** The seats as a game sits them (placeSeats()): each slot's position mapped to its player. */
function seated(geometry: SeatGeometry, positions: readonly number[]): Map<number, number> {
  return new Map(placeSeats(geometry, positions).flatMap((slot) => (slot.occupant == null ? [] : [[slot.position, slot.occupant] as const])));
}

/** A live game's turn order: its players clockwise round the table, in the seats they sit in. */
export function tableTurnOrder(playerCount: number, facing: Facing, positions: readonly number[]): number[] {
  const geometry = seatGeometry(playerCount, facing);
  return turnOrder(geometry, positions, seated(geometry, positions));
}

/**
 * Which way the centre button's pointer aims at a player's seat, in degrees clockwise from
 * straight up (CSS rotate()), -180 to 180, on a table `width` by `height`.
 */
export function turnPointer(playerCount: number, facing: Facing, positions: readonly number[], player: number, width: number, height: number): number {
  const geometry = seatGeometry(playerCount, facing);
  const slotPosition = [...seated(geometry, positions)].find(([, occupant]) => occupant === player)?.[0];
  const slot = geometry.slots.find((s) => s.position === slotPosition);
  if (!slot) return 0;
  const total = geometry.columns.reduce((sum, w) => sum + w, 0);
  const left = geometry.columns.slice(0, slot.col - 1).reduce((sum, w) => sum + w, 0);
  const span = geometry.columns.slice(slot.col - 1, slot.col - 1 + slot.colSpan).reduce((sum, w) => sum + w, 0);
  const x = ((left + span / 2) / total - 0.5) * width;
  const y = ((slot.row - 1 + slot.rowSpan / 2) / 2 - 0.5) * height;
  const deg = (Math.atan2(y, x) * 180) / Math.PI + 90;
  return deg > 180 ? deg - 360 : deg;
}
