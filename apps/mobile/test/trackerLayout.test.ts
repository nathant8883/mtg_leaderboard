import { seatGeometry, seatHubAt, seatMenuRoom, type Facing, type SeatBand, type SeatRotation } from '@podpal/core';
import { describe, expect, it } from 'vitest';

import {
  acrossAnswersPanel,
  acrossTitleRoom,
  answersFit,
  HUB_REACH,
  isSeatSwipe,
  isTopRow,
  rotationOf,
  seatChipsWidth,
  seatFit,
  sidewaysBox,
  slotRows,
  swipeOffsets,
  tableLayout,
  titleLineHeight,
  type TableSeat,
} from '@/features/tracker/layout';

const COUNTS = [2, 3, 4, 5, 6];
const FACINGS: Facing[] = ['across', 'outward', 'oneway'];

/** A band as the positions it holds: a number for a full-height seat, [far row, near row] for rows */
function shape(bands: SeatBand<TableSeat>[]) {
  return bands.map((band) =>
    band.kind === 'seat'
      ? band.slot.position
      : [band.far.map((cell) => cell.slot.position), band.near.map((cell) => cell.slot.position)],
  );
}

function turns(bands: SeatBand<TableSeat>[]): Record<number, SeatRotation> {
  const all = bands.flatMap((band) => (band.kind === 'seat' ? [band.slot] : [...band.far, ...band.near].map((cell) => cell.slot)));
  return Object.fromEntries(all.map((slot) => [slot.position, slot.rotation]));
}

describe('facing across is the table as it has always been', () => {
  // slotRows() and isTopRow() are the table the tracker drew before Facing: two flex rows of
  // equal cells, the top row turned 180°
  it.each(COUNTS)('%i players: one band of two rows, today’s slots in today’s order', (count) => {
    const table = tableLayout(count, 'across');
    expect(table.bands).toHaveLength(1);
    expect(shape(table.bands)).toEqual([slotRows(count)]);
  });

  it.each(COUNTS)('%i players: every cell is the same width and the top row alone is turned, by 180', (count) => {
    const table = tableLayout(count, 'across');
    const band = table.bands[0];
    if (band.kind !== 'rows') throw new Error('expected rows');
    expect([...band.far, ...band.near].map((cell) => cell.weight)).toEqual([...band.far, ...band.near].map(() => 1));
    for (const seat of table.seats) {
      expect(seat.rotation).toBe(isTopRow(seat.position, count) ? 180 : 0);
      expect(seat.colSpan).toBe(1);
      expect(seat.rowSpan).toBe(1);
    }
  });

  it('is written out here too, so a change to slotRows cannot move it', () => {
    expect(COUNTS.map((count) => shape(tableLayout(count, 'across').bands))).toEqual([
      [[[1], [2]]],
      [[[1, 2], [3, 4]]],
      [[[1, 2], [3, 4]]],
      [[[1, 2, 3], [4, 5, 6]]],
      [[[1, 2, 3], [4, 5, 6]]],
    ]);
  });

  it('is the default, and what an unknown facing reads as', () => {
    expect(tableLayout(4)).toEqual(tableLayout(4, 'across'));
    expect(tableLayout(4, 'sideways' as Facing)).toEqual(tableLayout(4, 'across'));
  });

  it('never fits a seat to its panel: the live game is drawn as it always was', () => {
    for (const count of COUNTS) expect(tableLayout(count, 'across').seats.every((seat) => !seat.fitted)).toBe(true);
    for (const facing of ['outward', 'oneway'] as const) {
      for (const count of COUNTS) expect(tableLayout(count, facing).seats.every((seat) => seat.fitted)).toBe(true);
    }
  });

  it('fits one thing with five or six players: the who-took-them-out card', () => {
    for (const count of COUNTS) {
      expect(tableLayout(count, 'across').seats.every((seat) => seat.fitsAnswers === count >= 5)).toBe(true);
    }
    // One way has the same thirds of the screen, so its card is fitted the same way
    for (const count of COUNTS) {
      expect(tableLayout(count, 'oneway').seats.every((seat) => seat.fitted && seat.fitsAnswers === count >= 5)).toBe(true);
    }
    // Outward fits everything already
    for (const count of COUNTS) expect(tableLayout(count, 'outward').seats.every((seat) => !seat.fitsAnswers)).toBe(true);
  });

  it('leaves the spare slot of 3 and 5 empty in the game and keeps it for seat assignment', () => {
    // A 3-player game where nobody took slot 2
    const playing = tableLayout(3, 'across', [1, 3, 4]);
    expect(playing.seats.map((seat) => seat.occupant)).toEqual([1, null, 3, 4]);
    // Seat assignment lays out every slot, each holding its own position
    expect(tableLayout(3, 'across').seats.map((seat) => seat.occupant)).toEqual([1, 2, 3, 4]);
    expect(tableLayout(5, 'across').seats.map((seat) => seat.occupant)).toEqual([1, 2, 3, 4, 5, 6]);
  });
});

describe('facing one way', () => {
  it.each(COUNTS)('%i players: the same two rows as across with nobody turned', (count) => {
    const table = tableLayout(count, 'oneway');
    expect(shape(table.bands)).toEqual(shape(tableLayout(count, 'across').bands));
    expect(table.seats.every((seat) => seat.rotation === 0)).toBe(true);
  });
});

describe('facing outward', () => {
  it('turns the two ends to the short sides with the seats between them top and bottom', () => {
    expect(shape(tableLayout(2, 'outward').bands)).toEqual([1, 2]);
    expect(shape(tableLayout(3, 'outward').bands)).toEqual([1, [[2], [3]]]);
    expect(shape(tableLayout(4, 'outward').bands)).toEqual([1, [[2], [3]], 4]);
    expect(shape(tableLayout(5, 'outward').bands)).toEqual([1, [[2, 3], [4]], 5]);
    expect(shape(tableLayout(6, 'outward').bands)).toEqual([1, [[2, 3], [4, 5]], 6]);
  });

  it('gives each seat its quarter or half turn', () => {
    expect(turns(tableLayout(2, 'outward').bands)).toEqual({ 1: 90, 2: -90 });
    expect(turns(tableLayout(3, 'outward').bands)).toEqual({ 1: 90, 2: 180, 3: 0 });
    expect(turns(tableLayout(4, 'outward').bands)).toEqual({ 1: 90, 2: 180, 3: 0, 4: -90 });
    expect(turns(tableLayout(5, 'outward').bands)).toEqual({ 1: 90, 2: 180, 3: 180, 4: 0, 5: -90 });
    expect(turns(tableLayout(6, 'outward').bands)).toEqual({ 1: 90, 2: 180, 3: 180, 4: 0, 5: 0, 6: -90 });
  });

  it('weights the bands and cells as the geometry’s columns', () => {
    const weights = (count: number) =>
      tableLayout(count, 'outward').bands.map((band) =>
        band.kind === 'seat' ? band.weight : { band: band.weight, far: band.far.map((c) => c.weight), near: band.near.map((c) => c.weight) },
      );
    expect(weights(2)).toEqual([1, 1]);
    expect(weights(3)).toEqual([0.75, { band: 1, far: [1], near: [1] }]);
    expect(weights(4)).toEqual([0.8, { band: 1, far: [1], near: [1] }, 0.8]);
    // Two seats over one: the one below is as wide as both
    expect(weights(5)).toEqual([0.8, { band: 2, far: [1, 1], near: [2] }, 0.8]);
    expect(weights(6)).toEqual([1.6, { band: 4, far: [2, 2], near: [2, 2] }, 1.6]);
  });

  it('has a seat for every player and no spare slot', () => {
    for (const count of COUNTS) {
      const table = tableLayout(count, 'outward');
      expect(table.seats.map((seat) => seat.occupant)).toEqual(Array.from({ length: count }, (_, i) => i + 1));
    }
  });
});

describe('every table', () => {
  it('draws each slot of the geometry exactly once, in position order', () => {
    for (const facing of FACINGS) {
      for (const count of COUNTS) {
        const table = tableLayout(count, facing);
        const drawn = table.bands.flatMap((band) =>
          band.kind === 'seat' ? [band.slot.position] : [...band.far, ...band.near].map((cell) => cell.slot.position),
        );
        expect(drawn).toEqual(seatGeometry(count, facing).slots.map((slot) => slot.position));
      }
    }
  });

  it('knows how each player’s seat is turned', () => {
    const outward = tableLayout(5, 'outward', [1, 2, 3, 4, 5]);
    expect([1, 2, 3, 4, 5].map((position) => rotationOf(outward, position))).toEqual([90, 180, 180, 0, -90]);
    const across = tableLayout(3, 'across', [1, 3, 4]);
    expect([1, 3, 4].map((position) => rotationOf(across, position))).toEqual([180, 0, 0]);
    // Nobody sits at 2
    expect(rotationOf(across, 2)).toBe(0);
  });

  it('seats players whose positions are not this table’s slots in position order', () => {
    // Positions kept from a 3-player table facing across, drawn facing outward (three slots)
    const table = tableLayout(3, 'outward', [1, 3, 4]);
    expect(table.seats.map((seat) => seat.occupant)).toEqual([1, 3, 4]);
    expect(rotationOf(table, 4)).toBe(0);
  });

  it('says where the centre button meets each panel, from its player’s side', () => {
    const hubs = (count: number, facing: Facing) =>
      tableLayout(count, facing).seats.map((seat) => (seat.hub ? `${seat.hub.y}-${seat.hub.x}` : null));
    // Two ends facing each other across the button: it is on the middle of each one's far edge
    expect(hubs(2, 'outward')).toEqual(['top-center', 'top-center']);
    expect(hubs(4, 'outward')).toEqual([null, 'top-center', 'top-center', null]);
    expect(hubs(5, 'outward')).toEqual([null, 'top-left', 'top-right', 'top-center', null]);
    expect(hubs(6, 'outward')).toEqual([null, 'top-left', 'top-right', 'top-right', 'top-left', null]);
    // Nobody turned: the far row has it on its near edge
    expect(hubs(4, 'oneway')).toEqual(['bottom-right', 'bottom-left', 'top-right', 'top-left']);
    expect(hubs(6, 'oneway')).toEqual([null, 'bottom-center', null, null, 'top-center', null]);
  });
});

describe('a seat facing a short side', () => {
  it('is laid out as wide as its cell is tall, centred, ready for a quarter turn', () => {
    // An end seat of a six-player table on an 844x390 phone
    const box = sidewaysBox(177, 382);
    expect(box).toEqual({ left: -102.5, top: 102.5, width: 382, height: 177 });
    // Its middle is the cell's middle, so the turn lands it on the cell
    expect(box.left + box.width / 2).toBe(177 / 2);
    expect(box.top + box.height / 2).toBe(382 / 2);
  });

  it('is the cell itself when the cell is square', () => {
    expect(sidewaysBox(200, 200)).toEqual({ left: 0, top: 0, width: 200, height: 200 });
  });
});

describe('the swipe into commander damage', () => {
  const pan = (translationX: number, translationY: number, velocityX: number, velocityY: number) => ({
    translationX,
    translationY,
    velocityX,
    velocityY,
  });

  it('is left and right across the screen for seats on the long sides, either way round', () => {
    for (const rotation of [0, 180] as const) {
      expect(swipeOffsets(rotation)).toEqual({ activeOffsetX: [-12, 12], failOffsetY: [-20, 20] });
      expect(isSeatSwipe(pan(61, 0, 301, 0), rotation)).toBe(true);
      expect(isSeatSwipe(pan(-61, 0, -301, 0), rotation)).toBe(true);
      expect(isSeatSwipe(pan(0, 200, 0, 900), rotation)).toBe(false);
    }
  });

  it('is up and down the screen for seats on the short sides: their own left and right', () => {
    for (const rotation of [90, -90] as const) {
      expect(swipeOffsets(rotation)).toEqual({ activeOffsetY: [-12, 12], failOffsetX: [-20, 20] });
      expect(isSeatSwipe(pan(0, 61, 0, 301), rotation)).toBe(true);
      expect(isSeatSwipe(pan(0, -61, 0, -301), rotation)).toBe(true);
      expect(isSeatSwipe(pan(200, 0, 900, 0), rotation)).toBe(false);
    }
  });

  it('needs the distance and the speed it always has', () => {
    expect(isSeatSwipe(pan(60, 0, 900, 0), 0)).toBe(false);
    expect(isSeatSwipe(pan(200, 0, 300, 0), 0)).toBe(false);
    expect(isSeatSwipe(pan(0, 60, 0, 900), 90)).toBe(false);
    expect(isSeatSwipe(pan(0, 200, 0, 300), -90)).toBe(false);
  });
});

describe('fitting a panel facing outward or one way', () => {
  it('keeps the sizes across has in a panel as big as across gives', () => {
    const fit = seatFit(414, 187, null);
    expect(fit.total).toBe(88);
    expect(fit.side).toBe(44);
    expect(fit.title).toBe(1);
    expect(fit.name).toEqual({ left: 44, right: 44, align: 'center' });
    expect(fit.marker).toBe('left');
    expect(fit.eliminate).toEqual({ edge: 'far', size: 44, lift: 0 });
    expect(fit.revive).toEqual({ side: 'right', size: 44 });
    expect([fit.hubTop, fit.hubBottom]).toEqual([0, 0]);
  });

  it('scales the total and the plus and minus with a narrower or shallower panel', () => {
    // The middle seats of six facing outward on an 844x390 phone
    const narrow = seatFit(229, 187, null);
    expect(narrow.total).toBe(74);
    expect(narrow.side).toBe(37);
    // An end seat of six: as wide as the phone is tall, 177 deep
    const shallow = seatFit(382, 177, null);
    expect(shallow.total).toBe(83);
    expect(shallow.side).toBe(42);
  });

  it('moves the first-player marker and the revive button out of the corner the centre button has', () => {
    expect(seatFit(414, 187, { x: 'left', y: 'top' }).marker).toBe('right');
    expect(seatFit(414, 187, { x: 'right', y: 'top' }).marker).toBe('left');
    expect(seatFit(414, 187, { x: 'right', y: 'top' }).revive.side).toBe('left');
    expect(seatFit(414, 187, { x: 'left', y: 'top' }).revive.side).toBe('right');
    // On the near edge it is in nobody's way
    expect(seatFit(414, 187, { x: 'right', y: 'bottom' }).revive.side).toBe('right');
  });

  it('puts the name to the player’s right of a centre button on the middle of the far edge', () => {
    const fit = seatFit(382, 414, { x: 'center', y: 'top' });
    expect(fit.name.align).toBe('flex-end');
    expect(fit.name.left).toBeGreaterThan(382 / 2 + 38);
    expect(fit.hubTop).toBe(HUB_REACH);
    expect(seatFit(836, 187, { x: 'center', y: 'bottom' }).hubBottom).toBe(HUB_REACH);
  });

  it('puts the name to the right in a panel too shallow to hold it above the total', () => {
    expect(seatFit(367, 138, null).name.align).toBe('flex-end');
    expect(seatFit(382, 177, null).name.align).toBe('center');
  });

  it('moves the eliminate button to the near edge in a narrow panel or beside a centre button on a far corner', () => {
    expect(seatFit(229, 187, null).eliminate).toEqual({ edge: 'near', size: 44, lift: 28 });
    expect(seatFit(473, 187, { x: 'left', y: 'top' }).eliminate).toEqual({ edge: 'near', size: 44, lift: 0 });
    expect(seatFit(180, 180, null).eliminate.size).toBe(32);
  });

  it('closes up "Return to Game" in a panel too narrow for it on one line', () => {
    expect(seatFit(175, 180, null).returnInset).toBeLessThan(seatFit(224, 187, null).returnInset);
    expect(seatFit(224, 187, null).returnInset).toBe(seatFit(414, 187, null).returnInset);
  });

  it('shrinks the titles and the revive button in a panel too narrow for them', () => {
    const fit = seatFit(229, 187, null);
    expect(fit.title).toBeCloseTo(229 / 275);
    expect(fit.revive.size).toBe(32);
  });
});

describe('who took them out, in a fitted panel', () => {
  /** The card's own depth with `answers` answers laid out as answersFit says */
  const depth = (width: number, height: number, hub: Parameters<typeof seatFit>[2], answers: number, across = false) => {
    const fit = across ? acrossAnswersPanel(width, height, hub) : seatFit(width, height, hub);
    const card = answersFit(fit, answers, across ? acrossTitleRoom(fit) : 0);
    const perRow = Math.max(1, Math.floor((width - 8 - 2 * card.padding + card.gap) / (card.maxWidth + card.gap)));
    const rows = Math.ceil(answers / perRow);
    return (
      8 + 2 * card.padding + fit.hubTop + fit.hubBottom + card.title + card.gap + rows * card.height + (rows - 1) * card.gap
    );
  };

  it('fits six answers in every panel a six-player table has on an 844x390 phone', () => {
    // Outward: the end seats, and the four between them
    expect(depth(382, 177, null, 6)).toBeLessThanOrEqual(177);
    expect(depth(229, 187, { x: 'left', y: 'top' }, 6)).toBeLessThanOrEqual(187);
    // One way: the middle seats have the centre button on the middle of an edge
    expect(depth(273, 187, { x: 'center', y: 'top' }, 6)).toBeLessThanOrEqual(187);
    expect(depth(273, 187, { x: 'center', y: 'bottom' }, 6)).toBeLessThanOrEqual(187);
    expect(depth(273, 187, null, 6)).toBeLessThanOrEqual(187);
  });

  it('fits them on a small phone too (667x375)', () => {
    expect(depth(367, 138, null, 6)).toBeLessThanOrEqual(138);
    expect(depth(180, 180, { x: 'right', y: 'top' }, 6)).toBeLessThanOrEqual(180);
    expect(depth(214, 180, { x: 'center', y: 'top' }, 6)).toBeLessThanOrEqual(180);
  });

  it('fits them facing across with five or six players, on both phones', () => {
    for (const count of [5, 6]) {
      for (const seat of tableLayout(count, 'across').seats) {
        // 844x390, then 667x375: a third of the width, half the height
        expect(depth(273, 187, seat.hub, 6, true)).toBeLessThanOrEqual(187);
        expect(depth(214, 180, seat.hub, 6, true)).toBeLessThanOrEqual(180);
      }
    }
    // The centre button is on the middle of the two middle seats' far edge
    expect(tableLayout(6, 'across').seats.map((seat) => seat.hub?.x ?? null)).toContain('center');
  });

  it('fits them facing one way with five or six players, on both phones', () => {
    for (const count of [5, 6]) {
      for (const seat of tableLayout(count, 'oneway').seats) {
        expect(depth(273, 187, seat.hub, 6, true)).toBeLessThanOrEqual(187);
        expect(depth(214, 180, seat.hub, 6, true)).toBeLessThanOrEqual(180);
        const panel = acrossAnswersPanel(214, 180, seat.hub);
        const card = answersFit(panel, 6, acrossTitleRoom(panel));
        // the answers start below the revive button unless the centre button already pushes them down
        if (panel.hubTop === 0) expect(card.padding + card.title + card.gap).toBeGreaterThanOrEqual(8 + panel.revive.size);
      }
    }
  });

  it('sizes the title to pass the revive button beside it, facing across', () => {
    // "ELIMINATED" is 165 wide at its full size in the browser's system font
    for (const [width, height] of [[214, 180], [246, 187], [273, 187], [303, 207], [333, 376]] as const) {
      const panel = acrossAnswersPanel(width, height, null);
      const titleEnd = (width - 8) / 2 + (165 * panel.title) / 2;
      const buttonStart = width - 8 - 8 - panel.revive.size;
      expect(titleEnd).toBeLessThan(buttonStart);
      expect(panel.title).toBeLessThanOrEqual(seatFit(width, height, null).title);
    }
    // and is its full size where there is room
    expect(acrossAnswersPanel(303, 207, null).title).toBe(1);
    // nothing else of the fit changes
    expect({ ...acrossAnswersPanel(214, 180, null), title: 0 }).toEqual({ ...seatFit(214, 180, null), title: 0 });
  });

  it('starts the answers below the revive button, facing across', () => {
    for (const [width, height] of [[214, 180], [273, 187], [303, 207]] as const) {
      const panel = acrossAnswersPanel(width, height, null);
      const card = answersFit(panel, 6, acrossTitleRoom(panel));
      // the button is 8 from the card's edge; the answers start a padding, the title and a gap from it
      expect(card.padding + card.title + card.gap).toBeGreaterThanOrEqual(8 + panel.revive.size);
      // under the centre button the title is its own depth, as in a fitted seat
      const under = acrossAnswersPanel(width, height, { x: 'center', y: 'top' });
      expect(answersFit(under, 6, acrossTitleRoom(under)).title).toBe(titleLineHeight(under.title));
    }
    // a fitted seat's card is as it was
    expect(answersFit(seatFit(273, 187, null), 6).title).toBe(titleLineHeight(seatFit(273, 187, null).title));
  });

  it('keeps answers the size across has them where there is room', () => {
    const card = answersFit(seatFit(382, 414, { x: 'center', y: 'top' }), 2);
    expect(card.height).toBe(44);
    expect(card.padding).toBe(12);
    expect(card.maxWidth).toBeLessThanOrEqual(180);
  });

  it('never lets one answer take the whole row', () => {
    for (const [width, answers] of [[229, 6], [273, 6], [382, 6], [414, 3], [836, 2]] as const) {
      const card = answersFit(seatFit(width, 187, null), answers);
      expect(card.maxWidth * 2 + card.gap).toBeLessThanOrEqual(width - 8 - 2 * card.padding);
    }
  });
});

describe('the seat menu on the phones', () => {
  const FACINGS: Facing[] = ['across', 'outward', 'oneway'];

  it('keeps clear of the centre button where the website does, at every table', () => {
    for (const facing of FACINGS) {
      for (let count = 2; count <= 6; count++) {
        const positions = Array.from({ length: count }, (_, i) => i + 1);
        for (const seat of tableLayout(count, facing, positions).seats) {
          if (seat.occupant === null) continue;
          expect(seatMenuRoom(seat.hub), `${facing} ${count} seat ${seat.occupant}`).toEqual(
            seatMenuRoom(seatHubAt(count, facing, positions, seat.occupant)),
          );
        }
      }
    }
  });

  it('gives the chips half the edge, less the turn clock', () => {
    expect(seatChipsWidth(400, null)).toBe(188);
    expect(seatChipsWidth(400, 'waiting')).toBe(134);
    expect(seatChipsWidth(400, 'active')).toBe(88);
  });

  it('brings the chips closer on a narrow seat, where the clock gives way', () => {
    expect(seatChipsWidth(320, 'waiting')).toBe(120);
    expect(seatChipsWidth(320, 'active')).toBe(100);
    expect(seatChipsWidth(100, 'active')).toBe(0);
  });
});

describe('facing across, the name and deck clear the centre button', () => {
  const aside = (count: number, facing: Facing = 'across') => tableLayout(count, facing).seats.map((seat) => seat.nameAside);

  it('moves both seats\' names aside at a table of two, where the button is in the middle of their far edges', () => {
    expect(aside(2)).toEqual([true, true]);
    expect(tableLayout(2).seats.every((seat) => seat.hub?.y === 'top' && seat.hub.x === 'center')).toBe(true);
  });

  it('leaves them centred at bigger tables, and to seatFit at the other facings', () => {
    for (const count of [3, 4, 5, 6]) expect(aside(count).some(Boolean)).toBe(false);
    for (const facing of ['outward', 'oneway'] as const) expect(aside(2, facing).some(Boolean)).toBe(false);
  });
});
