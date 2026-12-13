/**
 * The seat menu (Milo's seat menu): held open on a seat, it covers that seat and faces its
 * player. Rows run from the edge away from the player to their own edge: Alt win and Concede,
 * the chosen counter, then the counters' tabs. Counters show on the seat as chips in the two
 * corners of the player's own edge: poison, energy and experience in one, the Monarch and the
 * Initiative in the other. The web and the phones place both from here.
 */
import type { Facing, GameCounter } from '../types/game';
import { placeSeats, seatGeometry, seatHub, type SeatHub } from './seatGeometry';

/** The counters in the menu's tabs and on a seat's chips, in order */
export const SEAT_COUNTERS: readonly GameCounter[] = ['poison', 'energy', 'experience'];

/** How far the centre button reaches into a seat it touches, plus a little room */
export const SEAT_MENU_HUB_CLEAR = 44;

/** Below this height or width (in the player's own frame) the menu draws its tight size */
export const SEAT_MENU_TIGHT = { height: 170, width: 240 };

/** Where the centre button meets a seat at this table, from the player's side; null when it doesn't */
export function seatHubAt(playerCount: number, facing: Facing, positions: readonly number[], position: number): SeatHub | null {
  const geometry = seatGeometry(playerCount, facing);
  const seat = placeSeats(geometry, positions).find((slot) => slot.occupant === position);
  return seat ? seatHub(geometry, seat) : null;
}

export interface SeatMenuRoom {
  /** Padding at the edge away from the player, and at their own edge, that keeps the menu clear of the centre button */
  top: number;
  bottom: number;
  /** The chip corner the centre button covers on the player's own edge, if it does */
  chipsLift: 'left' | 'right' | 'center' | null;
}

/** The room a seat's menu and chips leave for the centre button */
export function seatMenuRoom(hub: SeatHub | null, base = 8): SeatMenuRoom {
  return {
    top: hub?.y === 'top' ? Math.max(base, SEAT_MENU_HUB_CLEAR) : base,
    bottom: hub?.y === 'bottom' ? Math.max(base, SEAT_MENU_HUB_CLEAR) : base,
    chipsLift: hub?.y === 'bottom' ? hub.x : null,
  };
}
