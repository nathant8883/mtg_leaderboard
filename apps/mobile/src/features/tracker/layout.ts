/**
 * The table on the shared phone, laid out from @podpal/core's seatGeometry for
 * the way the seats face (Facing): where each seat sits, how far it is turned
 * (0, 90, 180 or -90) and where the centre button meets it.
 *
 * Facing across is the table the tracker has always drawn: two rows, the far
 * one turned 180°. slotRows() and isTopRow() below are that table written out,
 * and what the geometry is pinned to in the tests.
 */
import {
  DEFAULT_FACING,
  getTotalSlots,
  isSideways,
  placeSeats,
  seatBands,
  seatFrameDelta,
  seatGeometry,
  seatHub,
  type Facing,
  type PlacedSeat,
  type SeatBand,
  type SeatHub,
  type SeatRotation,
} from '@podpal/core';

import { fontSizes, spacing } from '@/features/tracker/liveGameTheme';

/** Seats per row facing across: 1 for 2 players, 2 for 3-4, 3 for 5-6 */
export function seatsPerRow(playerCount: number): number {
  if (playerCount === 2) return 1;
  return playerCount <= 4 ? 2 : 3;
}

/** Facing across, position 1 is the top row for 2 players, positions 1-2 for 3-4, positions 1-3 for 5-6 */
export function isTopRow(position: number, playerCount: number): boolean {
  return position <= seatsPerRow(playerCount);
}

/** Every slot position facing across, in grid order (top row first, left to right) */
export function slotPositions(playerCount: number): number[] {
  return Array.from({ length: getTotalSlots(playerCount) }, (_, i) => i + 1);
}

/** Slot positions facing across, split into [topRow, bottomRow] */
export function slotRows(playerCount: number): [number[], number[]] {
  const perRow = seatsPerRow(playerCount);
  const slots = slotPositions(playerCount);
  return [slots.slice(0, perRow), slots.slice(perRow)];
}

// ---- the table ---------------------------------------------------------------

/** One slot of the table: where it is, how it is turned and who sits in it */
export interface TableSeat extends PlacedSeat {
  /**
   * Where the centre button meets this seat's panel, as its player sees the
   * panel ('top' is the edge away from them); null when it does not reach it
   */
  hub: SeatHub | null;
  /**
   * Facing outward or one way: the panel fits what it draws to its own size
   * and keeps it clear of the centre button. Facing across is drawn exactly
   * as it always has been, so this is false there.
   */
  fitted: boolean;
  /**
   * Facing across at a table of two the centre button sits in the middle of
   * each seat's far edge, so the name and deck move to the player's right of
   * it, where the website has them.
   */
  nameAside: boolean;
  /**
   * Facing across or one way with five or six players, the who-took-them-out
   * card has up to six answers in a third of the screen's width with the
   * revive button in the corner beside its title: the title is sized to pass
   * the button and the answers start below it. Facing across that card is the
   * one thing fitted to the panel; everything else is drawn as it always was.
   */
  fitsAnswers: boolean;
  /** The far corner the first-player marker takes facing across, where the seat is not fitted */
  marker: 'left' | 'right';
}

/** Facing across, the first-player marker sits in the corner on the table's outer edge, as it always has */
const ACROSS_MARKER: Record<number, Record<number, 'left' | 'right'>> = {
  2: { 1: 'right', 2: 'left' },
  4: { 1: 'right', 2: 'left', 3: 'left', 4: 'right' },
  6: { 1: 'right', 2: 'right', 3: 'left', 4: 'left', 5: 'right', 6: 'right' },
};

function acrossMarker(playerCount: number, slot: number): 'left' | 'right' {
  const table = playerCount <= 2 ? ACROSS_MARKER[2] : playerCount <= 4 ? ACROSS_MARKER[4] : ACROSS_MARKER[6];
  return table[slot] ?? 'right';
}

export interface TableLayout {
  facing: Facing;
  /**
   * The table as flex boxes, left to right. Facing across or one way that is
   * one band of two rows; facing outward the end seats are bands of their own.
   */
  bands: SeatBand<TableSeat>[];
  /** Every slot, in slot order */
  seats: TableSeat[];
}

/**
 * The table for a player count and a facing. `seated` are the positions of
 * the players at the table (the live game); leave it out for every slot of
 * the table, each holding its own position (seat assignment). A slot's
 * `occupant` is the position drawn in it, null for a slot left empty.
 */
export function tableLayout(playerCount: number, facing: Facing = DEFAULT_FACING, seated?: readonly number[]): TableLayout {
  const geometry = seatGeometry(playerCount, facing);
  const fitted = geometry.facing !== 'across';
  const fitsAnswers = geometry.facing !== 'outward' && playerCount >= 5;
  const seats = placeSeats(geometry, seated ?? geometry.slots.map((slot) => slot.position)).map((seat) => ({
    ...seat,
    hub: seatHub(geometry, seat),
    fitted,
    nameAside: !fitted && playerCount <= 2,
    fitsAnswers,
    marker: acrossMarker(playerCount, seat.position),
  }));
  return { facing: geometry.facing, bands: seatBands(geometry.columns, seats), seats };
}

/** How far the seat `position` is drawn in is turned; 0 when it has no seat */
export function rotationOf(table: TableLayout, position: number): SeatRotation {
  return table.seats.find((seat) => seat.occupant === position)?.rotation ?? 0;
}

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * A seat facing a short side is laid out for its long side and then turned,
 * not squeezed: inside a cell `width` by `height` its panel is `height` wide
 * and `width` tall, centred, so a quarter turn about its middle fills the cell.
 */
export function sidewaysBox(width: number, height: number): Box {
  return { left: (width - height) / 2, top: (height - width) / 2, width: height, height: width };
}

// ---- the swipe into commander damage -------------------------------------------

/** Swipe distance (pt) and speed (pt/s) that enter commander damage, as on web */
export const SWIPE_DISTANCE = 60;
export const SWIPE_VELOCITY = 300;

/**
 * The pan that enters commander damage runs along the player's own left and
 * right, which for a seat facing a short side is up and down the screen. The
 * gesture handler measures across the screen, so the offsets that start and
 * fail the pan swap axes with the seat. The two that do not apply are
 * undefined.
 */
export function swipeOffsets(rotation: SeatRotation): {
  activeOffsetX?: [number, number];
  activeOffsetY?: [number, number];
  failOffsetX?: [number, number];
  failOffsetY?: [number, number];
} {
  const along: [number, number] = [-12, 12];
  const away: [number, number] = [-20, 20];
  return isSideways(rotation)
    ? { activeOffsetY: along, failOffsetX: away }
    : { activeOffsetX: along, failOffsetY: away };
}

/** True when a finished pan (movement and speed across the screen) is a swipe to the player's own left or right */
export function isSeatSwipe(
  pan: { translationX: number; translationY: number; velocityX: number; velocityY: number },
  rotation: SeatRotation,
): boolean {
  const moved = seatFrameDelta(pan.translationX, pan.translationY, rotation).x;
  const speed = seatFrameDelta(pan.velocityX, pan.velocityY, rotation).x;
  return Math.abs(moved) > SWIPE_DISTANCE && Math.abs(speed) > SWIPE_VELOCITY;
}

// ---- fitting a panel that faces outward or one way ---------------------------------
//
// Facing across, a seat's sizes are fixed, as they always have been. The other
// facings have panels narrower and shallower than across ever gives, and put
// the centre button on other parts of a panel, so there a seat fits what it
// draws to its measured size. Everything here is in the player's own frame:
// `width` is their left to right, 'top' is the edge away from them.

/** The narrowest panel facing across gives an 844x390 phone (six players): what the live game's sizes are drawn for */
const DRAWN_FOR = { width: 273, height: 187 };
/** The life total and the plus and minus beside it, as across has them */
const TOTAL_SIZE = 88;
const SIDE_SIZE = 44;
/** How far the centre button and its glow reach into a panel they touch, and to either side of their middle */
export const HUB_REACH = 40;
const HUB_HALF = 44;
/** The round corner buttons (revive, eliminate) and the first-player marker with its margin */
const CORNER_BUTTON = 44;
const SMALL_CORNER_BUTTON = 32;
const MARKER_ROOM = 44;
/** "Eliminated" and "Commander" are this wide at their full size with a corner button either side */
const TITLE_ROOM = 275;
/** A panel under this depth has no room for the name above the life total */
const SHALLOW = 156;
/** Under this width the commander damage panel's lines reach its corner button */
const NARROW = 296;
const VERY_NARROW = 200;
/** How far the commander damage panel's lines move up from an eliminate button on the near edge */
const ELIMINATE_LIFT = 28;
/** From this width three answers can share a row */
const WIDE_ANSWERS = 300;
/** An answer on the who-took-them-out card: as tall as across has it, and the least it can be */
const ANSWER_HEIGHT = 44;
const MIN_ANSWER_HEIGHT = 24;
const ANSWER_MAX_WIDTH = 180;
/** The card's border, on each side */
const CARD_BORDER = 4;

export interface SeatFit {
  /** The panel's own size, in its player's frame */
  width: number;
  height: number;
  /** Font size of the life or commander damage total */
  total: number;
  /** Font size of the plus and minus (and the change shown in their place) */
  side: number;
  /**
   * Name and deck: along the far edge between the corners, or out to the
   * player's right where the centre button has the middle of that edge or the
   * panel is too shallow to hold them above the total
   */
  name: { left: number; right: number; align: 'center' | 'flex-end' };
  /** The far corner the first-player marker takes: the one the centre button is not in */
  marker: 'left' | 'right';
  /** Scale of "Eliminated" and of the commander damage title: 1 where the panel is wide enough for them */
  title: number;
  /** Room the centre button takes at the far and near edge of whatever fills the panel */
  hubTop: number;
  hubBottom: number;
  /**
   * The commander damage panel's eliminate button, on the player's right: the
   * far corner as across has it, or the near one. `lift` raises the panel's
   * lines clear of a button on the near edge.
   */
  eliminate: { edge: 'far' | 'near'; size: number; lift: number };
  /** Padding left and right of "Return to game": less in a panel too narrow for it on one line */
  returnInset: number;
  /** The eliminated card's revive button: the far corner the centre button is not in */
  revive: { side: 'left' | 'right'; size: number };
}

/** How a panel `width` by `height` (in its player's frame) fits what it draws around the centre button */
/** Where an across seat's name and deck sit when they move aside of the centre button (`nameAside`) */
export const ACROSS_NAME_ASIDE = { left: '50%', marginLeft: HUB_HALF, alignItems: 'flex-end' } as const;

export function seatFit(width: number, height: number, hub: SeatHub | null): SeatFit {
  const scale = Math.min(1, width / DRAWN_FOR.width, height / DRAWN_FOR.height);
  const hubOnFarEdge = hub?.y === 'top' ? hub.x : null;
  const nameAside = hubOnFarEdge === 'center' || height < SHALLOW;
  const eliminateNear = width < NARROW || hubOnFarEdge === 'left' || hubOnFarEdge === 'right';
  return {
    width,
    height,
    total: Math.round(TOTAL_SIZE * scale),
    side: Math.round(SIDE_SIZE * scale),
    name: nameAside
      ? { left: width / 2 + HUB_HALF, right: spacing.md, align: 'flex-end' }
      : { left: MARKER_ROOM, right: MARKER_ROOM, align: 'center' },
    marker: hubOnFarEdge === 'left' ? 'right' : 'left',
    title: Math.min(1, width / TITLE_ROOM),
    hubTop: hubOnFarEdge === 'center' ? HUB_REACH : 0,
    hubBottom: hub?.y === 'bottom' && hub.x === 'center' ? HUB_REACH : 0,
    eliminate: {
      edge: eliminateNear ? 'near' : 'far',
      size: width < VERY_NARROW ? SMALL_CORNER_BUTTON : CORNER_BUTTON,
      // In a narrow panel the last line would run into a button on the near edge
      lift: eliminateNear && width < NARROW ? ELIMINATE_LIFT : 0,
    },
    returnInset: width < VERY_NARROW ? spacing.sm : spacing.lg,
    revive: {
      side: hubOnFarEdge === 'right' ? 'left' : 'right',
      size: width < DRAWN_FOR.width ? SMALL_CORNER_BUTTON : CORNER_BUTTON,
    },
  };
}

/**
 * Facing across or one way with five or six players the title has the revive
 * button beside it and is as deep, so the answers start below both. Under the
 * centre button the title is below the revive button already.
 */
export function acrossTitleRoom(panel: SeatFit): number {
  return panel.hubTop > 0 ? 0 : panel.revive.size;
}

/** "Eliminated" at its full size, with room to spare for a heavier system font */
const TITLE_WIDTH = 170;
/** The least the title and the revive button beside it are apart */
const TITLE_CLEAR = 4;

/**
 * The panel the who-took-them-out card is fitted to facing across or one way
 * with five or six players. The card's lines are centred there with the revive button
 * in the corner beside them, so the title is sized to pass the button.
 */
export function acrossAnswersPanel(width: number, height: number, hub: SeatHub | null): SeatFit {
  const seat = seatFit(width, height, hub);
  // Facing one way the far row has the centre button on its near edge as well as the
  // revive button beside the title: with the small button three rows of answers still fit
  const fit = seat.hubBottom > 0 ? { ...seat, revive: { ...seat.revive, size: SMALL_CORNER_BUTTON } } : seat;
  const beside = (width - 2 * CARD_BORDER) / 2 - spacing.sm - fit.revive.size - TITLE_CLEAR;
  return { ...fit, title: Math.min(fit.title, (2 * beside) / TITLE_WIDTH) };
}

export interface AnswersFit {
  /** The card's padding and the gap between its title and answers */
  padding: number;
  gap: number;
  /** The depth the title is given */
  title: number;
  /** Each answer's height, the most it may be wide, and its own padding left and right */
  height: number;
  maxWidth: number;
  inset: number;
}

/**
 * The who-took-them-out card in a panel that faces outward or one way, or
 * across with five or six players:
 * `answers` choices (every player who could have, and "scooped") under the
 * title. Two answers share a row whatever the names (three in a wide panel
 * with five or more). Where the rows fit as across draws them they are drawn
 * that way; where they do not, the card closes up until they do.
 * `titleRoom` is the least depth the title has: the revive button's, where
 * the answers would otherwise start beside it.
 */
export function answersFit(fit: SeatFit, answers: number, titleRoom = 0): AnswersFit {
  const perRow = fit.width >= WIDE_ANSWERS && answers >= 5 ? 3 : 2;
  const rows = Math.max(1, Math.ceil(answers / perRow));
  const title = Math.max(titleLineHeight(fit.title), titleRoom);
  /** The height each answer can have with this padding and gap */
  const each = (padding: number, gap: number) => {
    const room = fit.height - 2 * CARD_BORDER - 2 * padding - fit.hubTop - fit.hubBottom - title - gap;
    return Math.floor((room - (rows - 1) * gap) / rows);
  };
  const roomy = each(spacing.md, spacing.sm) >= ANSWER_HEIGHT;
  const padding = roomy ? spacing.md : spacing.sm;
  const gap = roomy ? spacing.sm : spacing.xs;
  const inner = fit.width - 2 * CARD_BORDER - 2 * padding;
  return {
    padding,
    gap,
    title,
    height: Math.max(MIN_ANSWER_HEIGHT, Math.min(ANSWER_HEIGHT, each(padding, gap))),
    maxWidth: Math.min(ANSWER_MAX_WIDTH, Math.floor((inner - (perRow - 1) * gap) / perRow)),
    inset: roomy ? spacing.md : spacing.sm,
  };
}

/** Font size and line height of a title ("Eliminated", "Commander") at a fit's scale */
export function titleSize(scale: number): number {
  return Math.round(fontSizes.xl * scale);
}

export function titleLineHeight(scale: number): number {
  return Math.round(titleSize(scale) * 1.2);
}

// ---- setup -----------------------------------------------------------------------

export const LIFE_PRESETS = [20, 30, 40] as const;
export const MIN_LIFE = 1;
export const MAX_LIFE = 200;

export function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

// ---- the seat menu's chips ---------------------------------------------------

/** A seat this narrow keeps its chips closer to the turn clock, which gives way to them */
export const COUNTERS_NARROW = 320;

/**
 * How wide each group of a seat's chips may grow, in a seat `width` wide: half the edge, less
 * room for the turn clock in the middle (the turn's own clock is the wide one). On a narrow seat
 * the clock drops its Total word, and the turn's clock its total, so the chips come closer.
 */
export function seatChipsWidth(width: number, clock: 'active' | 'waiting' | null): number {
  const narrow = width <= COUNTERS_NARROW;
  const clear = clock === 'active' ? (narrow ? 60 : 112) : clock === 'waiting' ? (narrow ? 40 : 66) : 12;
  return Math.max(0, width / 2 - clear);
}
