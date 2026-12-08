#!/usr/bin/env node
// The live game, driven the same way every time, for proving it hasn't changed between two commits.
//
//   node tools/v2-check/live-game.mjs --slot 1 [--players 2,3,4,5,6] [--facing across,outward,oneway] [--out dir]
//
// Opens Quick Play in the web tracker at 844x390, starts a game at 40 life with the clock held,
// picks seat 1 to go first, plays a fixed run of life changes (taps and one press-and-hold) and
// shoots the table, then the open menu. One game per player count and facing asked for; without
// --players and --facing it is one 4-player game facing across.
// Output: <out>/live-game/table.png and menu.png for that default game, otherwise
// table-<players>-<facing>.png and menu-<players>-<facing>.png.
// Compare two runs with pixeldiff.mjs. README.md lists what this depends on in the app.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { heldPage, launch, list, outRoot, parseArgs, phoneContext, slotSettings, ticker, usage, watchNetwork } from './lib.mjs';

const { flags } = parseArgs();
if (flags.help) {
  console.log(usage(import.meta.url));
  process.exit(0);
}

const base = String(flags.base || slotSettings(flags.slot ?? 0).web_url).replace(/\/$/, '');
const outDir = join(outRoot(flags), 'live-game');
const GAME_NIGHT = new Date('2026-12-06T20:00:00'); // the clock every run is held at

// Setup and seats, by what the controls say, so restyling them doesn't matter
const LIFE = 40;
const START = ['Start Game', 'Quick Play', 'Skip seats', 'Start', 'Play'];
const FACING = { across: 'Across', outward: 'Outward', oneway: 'One way' };

// The live game itself is frozen (it must stay as it is at cdd719e), so its own class names are safe to use
const SEAT = '.players-grid .player-slot';
const MINUS = '.life-btn-left';
const PLUS = '.life-btn-right';
const LIFE_TOTAL = '.life-total';
const MENU = '.floating-menu-btn';

// [seat, button, taps], in this order, for the seats the table has. Then one hold: minus on seat 4
// (the last seat of a smaller table) held past the hold delay takes 10 in one step.
const TAPS = [[1, MINUS, 3], [2, PLUS, 2], [3, MINUS, 7], [4, MINUS, 1], [5, PLUS, 4], [6, MINUS, 5], [1, PLUS, 1]];
const HOLD_SEAT = 4;
const HOLD_MS = 600;
const HOLD_STEP = 10;

const explicit = flags.players !== undefined || flags.facing !== undefined;
const counts = (flags.players === undefined ? ['4'] : list(flags.players)).map(Number);
const facings = flags.facing === undefined ? ['across'] : list(flags.facing);
for (const count of counts) if (!(count >= 2 && count <= 6)) throw new Error(`--players takes 2 to 6, not ${count}`);
for (const facing of facings) if (!FACING[facing]) throw new Error(`--facing takes ${Object.keys(FACING).join(', ')}, not ${facing}`);

/** The run of changes for a table of `count`, and the totals it leaves */
function plan(count) {
  const taps = TAPS.filter(([seat]) => seat <= count);
  const hold = Math.min(HOLD_SEAT, count);
  const lives = Array.from({ length: count }, () => LIFE);
  for (const [seat, which, times] of taps) lives[seat - 1] += which === PLUS ? times : -times;
  lives[hold - 1] -= HOLD_STEP;
  return { taps, hold, expected: lives.map(String) };
}

async function play(browser, count, facing) {
  const { taps, hold, expected } = plan(count);
  const context = await phoneContext(browser, { landscape: true });
  // A guest session, as the web app keeps one (contexts/AuthContext.tsx)
  await context.addInitScript(() => {
    localStorage.setItem('mtg_guest_mode', 'true');
    localStorage.setItem('pwa-install-dismissed', 'true');
  });
  const page = await heldPage(context, GAME_NIGHT);
  const advance = ticker(page, watchNetwork(page));
  const button = (name) => page.getByRole('button', { name, exact: true }).first();
  const seats = page.locator(SEAT);

  try {
    await page.goto(`${base}/match-tracker?mode=quick`, { waitUntil: 'domcontentloaded' });
    await advance(1500);
    await page.evaluate(() => document.fonts.ready);

    // Setup: players, 40 life and the facing, then whichever button starts a game without choosing seats.
    // A build from before Facing has no facing buttons and only plays across.
    for (const choice of [String(count), String(LIFE)]) {
      if (await button(choice).isVisible()) await button(choice).click();
    }
    if (await button(FACING[facing]).isVisible()) await button(FACING[facing]).click();
    else if (facing !== 'across') throw new Error(`no button named ${FACING[facing]} on the setup screen`);
    for (let presses = 0; (await seats.count()) !== count; presses += 1) {
      const names = await Promise.all(START.map(async (name) => ((await button(name).isVisible()) ? name : null)));
      const start = names.find(Boolean);
      if (!start || presses > 3) throw new Error(`no way into the game: looked for a button named ${START.join(' / ')}`);
      await button(start).click();
      await page.waitForTimeout(150); // real time for React to draw; the game's own clock has not moved
    }

    // Who goes first: tap seat 1
    await seats.nth(0).click();
    await advance(1000);

    for (const [seat, which, times] of taps) {
      for (let i = 0; i < times; i += 1) {
        await seats.nth(seat - 1).locator(which).click();
        await advance(250);
      }
    }
    const held = await seats.nth(hold - 1).locator(MINUS).boundingBox();
    await page.mouse.move(held.x + held.width / 2, held.y + held.height / 2);
    await page.mouse.down();
    await advance(HOLD_MS);
    await page.mouse.up();
    await advance(3000); // the +/- counts beside each total clear a second after the last change

    const lives = (await page.locator(`${SEAT} ${LIFE_TOTAL}`).allInnerTexts()).map((text) => text.trim());
    if (lives.join() !== expected.join()) {
      throw new Error(`${count} players facing ${facing}: life totals are ${lives.join(', ')}; this run of changes should leave ${expected.join(', ')}`);
    }

    const suffix = explicit ? `-${count}-${facing}` : '';
    const table = join(outDir, `table${suffix}.png`);
    const menu = join(outDir, `menu${suffix}.png`);
    mkdirSync(outDir, { recursive: true });
    await page.screenshot({ path: table, animations: 'disabled' });
    await page.locator(MENU).click();
    await advance(1000);
    await page.screenshot({ path: menu, animations: 'disabled' });
    console.log(`${count} ${facing}  life ${lives.join(' ')}  ${table}  ${menu}`);
  } finally {
    await context.close();
  }
}

const browser = await launch();
try {
  for (const count of counts) {
    for (const facing of facings) await play(browser, count, facing);
  }
} finally {
  await browser.close();
}
