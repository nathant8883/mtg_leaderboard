#!/usr/bin/env node
// The live game, driven the same way every time, for proving it hasn't changed between two commits.
//
//   node tools/v2-check/live-game.mjs --slot 1 [--out dir]
//
// Opens Quick Play in the web tracker at 844x390, starts a 4-player game at 40 life with the clock
// held, picks seat 1 to go first, plays a fixed run of life changes (taps and one press-and-hold)
// and shoots the table, then the open menu. Output: <out>/live-game/table.png and menu.png.
// Compare two runs with pixeldiff.mjs. README.md lists what this depends on in the app.
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { heldPage, launch, outRoot, parseArgs, phoneContext, slotSettings, ticker, watchNetwork } from './lib.mjs';

const { flags } = parseArgs();
if (flags.help) {
  console.log(readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 9).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'));
  process.exit(0);
}

const base = String(flags.base || slotSettings(flags.slot ?? 0).web_url).replace(/\/$/, '');
const outDir = join(outRoot(flags), 'live-game');
const GAME_NIGHT = new Date('2026-12-06T20:00:00'); // the clock every run is held at

// Setup and seats, by what the controls say, so restyling them doesn't matter
const PLAYERS = '4';
const LIFE = '40';
const START = ['Start Game', 'Skip seats', 'Start', 'Play'];

// The live game itself is frozen (it must stay as it is at cdd719e), so its own class names are safe to use
const SEAT = '.players-grid .player-slot';
const MINUS = '.life-btn-left';
const PLUS = '.life-btn-right';
const LIFE_TOTAL = '.life-total';
const MENU = '.floating-menu-btn';

// [seat, button, taps], then one hold: seat 4 minus held past the hold delay takes 10 in one step
const TAPS = [[1, MINUS, 3], [2, PLUS, 2], [3, MINUS, 7], [4, MINUS, 1], [1, PLUS, 1]];
const HOLD = { seat: 4, button: MINUS, ms: 600 };
const EXPECTED = ['38', '42', '33', '29'];

const browser = await launch();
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

  // Setup: 4 players, 40 life, then whichever button starts a game without choosing seats
  for (const choice of [PLAYERS, LIFE]) {
    if (await button(choice).isVisible()) await button(choice).click();
  }
  for (let presses = 0; (await seats.count()) !== 4; presses += 1) {
    const names = await Promise.all(START.map(async (name) => ((await button(name).isVisible()) ? name : null)));
    const start = names.find(Boolean);
    if (!start || presses > 3) throw new Error(`no way into the game: looked for a button named ${START.join(' / ')}`);
    await button(start).click();
    await page.waitForTimeout(150); // real time for React to draw; the game's own clock has not moved
  }

  // Who goes first: tap seat 1
  await seats.nth(0).click();
  await advance(1000);

  for (const [seat, which, taps] of TAPS) {
    for (let i = 0; i < taps; i += 1) {
      await seats.nth(seat - 1).locator(which).click();
      await advance(250);
    }
  }
  const held = await seats.nth(HOLD.seat - 1).locator(HOLD.button).boundingBox();
  await page.mouse.move(held.x + held.width / 2, held.y + held.height / 2);
  await page.mouse.down();
  await advance(HOLD.ms);
  await page.mouse.up();
  await advance(3000); // the +/- counts beside each total clear a second after the last change

  const lives = (await page.locator(`${SEAT} ${LIFE_TOTAL}`).allInnerTexts()).map((text) => text.trim());
  if (lives.join() !== EXPECTED.join()) {
    throw new Error(`life totals are ${lives.join(', ')}; this run of changes should leave ${EXPECTED.join(', ')}`);
  }

  mkdirSync(outDir, { recursive: true });
  await page.screenshot({ path: join(outDir, 'table.png'), animations: 'disabled' });
  await page.locator(MENU).click();
  await advance(1000);
  await page.screenshot({ path: join(outDir, 'menu.png'), animations: 'disabled' });
  console.log(`life ${lives.join(' ')}  ${join(outDir, 'table.png')}  ${join(outDir, 'menu.png')}`);
} finally {
  await browser.close();
}
