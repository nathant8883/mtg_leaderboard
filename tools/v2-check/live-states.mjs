#!/usr/bin/env node
// The live game's states, each opened straight from a saved game, for proving a change touched
// only what it meant to, and for checking that the who-took-them-out card fits its seat.
//
//   node tools/v2-check/live-states.mjs --slot 1 [--players 2,3,4,5,6] [--facing across,outward,oneway]
//        [--size 844x390,667x375,568x320] [--states table,first,menu,damage,out,question] [--out dir]
//
// A game of Nathan, Jess, Priya, Theo, Owen and Kai (as many as the table has) at fixed life totals is
// written to localStorage as the tracker saves one, the tracker is opened as a guest with the clock
// held, and each state is shot:
//   first       before anyone is chosen to go first
//   table       the table
//   menu        the centre menu open
//   damage      commander damage, tracking seat 1
//   out         the first half of the seats knocked out by the last seat, and the same table again
//               with them scooped (out-killed, out-scooped)
//   question    one shot per seat with "Who took them out?" up in that seat, which also has the
//               first-player marker (question-<seat>), and seat 1 again without a revive button
//               (question-forced)
// Without --players, --facing and --size it is 4 players, across, 844x390. Defaults to every state.
// Output: <out>/live-states/<width>x<height>/<players>-<facing>-<state>.png
//
// For every question shot the card is measured: each answer, the title and the line under it must lie
// inside the card, and none of them, the revive button, the first-player marker or the centre menu may
// overlap another. What does not fit is printed and the exit code is 1.
// Compare two runs with pixeldiff.mjs.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { heldPage, launch, list, outRoot, parseArgs, SCALE, slotSettings, ticker, usage, watchNetwork } from './lib.mjs';

const { flags } = parseArgs();
if (flags.help) {
  console.log(usage(import.meta.url));
  process.exit(0);
}

const base = String(flags.base || slotSettings(flags.slot ?? 0).web_url).replace(/\/$/, '');
const GAME_NIGHT = new Date('2026-12-06T20:00:00');
const NAMES = ['Nathan', 'Jess', 'Priya', 'Theo', 'Owen', 'Kai'];
const DECKS = ['Extra Turns, Sorry', 'Ninja Tax', 'Counters Matter', 'The Returned King', 'Lands Matter', 'Big Red'];
const LIVES = [38, 42, 33, 29, 44, 35];
const STATES = ['first', 'table', 'menu', 'damage', 'out', 'question'];
const FACINGS = ['across', 'outward', 'oneway'];

const counts = (flags.players === undefined ? ['4'] : list(flags.players)).map(Number);
const facings = flags.facing === undefined ? ['across'] : list(flags.facing);
const sizes = (flags.size === undefined ? ['844x390'] : list(flags.size)).map((size) => {
  const [width, height] = size.split('x').map(Number);
  if (!(width > 0 && height > 0)) throw new Error(`--size takes <width>x<height>, not ${size}`);
  return { width, height };
});
const states = flags.states === undefined ? STATES : list(flags.states);
for (const count of counts) if (!(count >= 2 && count <= 6)) throw new Error(`--players takes 2 to 6, not ${count}`);
for (const facing of facings) if (!FACINGS.includes(facing)) throw new Error(`--facing takes ${FACINGS.join(', ')}, not ${facing}`);
for (const state of states) if (!STATES.includes(state)) throw new Error(`--states takes ${STATES.join(', ')}, not ${state}`);

/** A saved game as pages/MatchTracker.tsx keeps one under mtg_active_match */
function savedGame(count, facing, change = () => {}) {
  const players = Array.from({ length: count }, (_, i) => ({
    position: i + 1,
    playerId: `seat-${i + 1}`,
    playerName: NAMES[i],
    deckId: `deck-${i + 1}`,
    deckName: DECKS[i],
    commanderName: '',
    commanderImageUrl: '',
    isGuest: false,
  }));
  const playerStates = {};
  for (const player of players) {
    playerStates[player.position] = {
      life: LIVES[player.position - 1],
      eliminated: false,
      eliminatedAt: null,
      revived: false,
      forceEliminated: false,
      commanderDamage: {},
      eliminationConfirmed: false,
    };
  }
  const game = {
    playerCount: count,
    players,
    layout: 'table',
    facing,
    startingLife: 40,
    currentStep: 'game',
    isQuickPlay: false,
    gameState: {
      startTime: new Date(GAME_NIGHT.getTime() - 25 * 60 * 1000).toISOString(),
      elapsedSeconds: 25 * 60,
      firstPlayerPosition: 1,
      playerStates,
    },
  };
  change(game.gameState, playerStates);
  return game;
}

const knockedOut = (state, extra) => Object.assign(state, { life: 0, eliminated: true, eliminatedAt: GAME_NIGHT.getTime() - 60000 }, extra);

/** What to shoot for a table of `count`: [name, change to the saved game, what to do once it is up] */
function shotsFor(count) {
  const shots = [];
  const has = (state) => states.includes(state);
  if (has('first')) shots.push(['first', (game) => delete game.firstPlayerPosition]);
  if (has('table')) shots.push(['table']);
  if (has('menu')) shots.push(['menu', undefined, async (page, advance) => {
    await page.locator('.floating-menu-btn').click();
    await advance(1000);
  }]);
  if (has('damage')) shots.push(['damage', undefined, async (page, advance) => {
    // Seat 1's name, pressed where it is: in some seats the centre menu lies over part of it
    await page.locator('.players-grid .player-slot').first().getByText(NAMES[0], { exact: true }).dispatchEvent('click');
    await advance(1000);
  }]);
  if (has('out')) {
    const half = Math.max(1, Math.floor(count / 2));
    shots.push(['out-killed', (game, seats) => {
      for (let seat = 1; seat <= half; seat += 1) knockedOut(seats[seat], { eliminationConfirmed: true, eliminationType: 'kill', eliminatedByPlayerId: `seat-${count}` });
    }]);
    shots.push(['out-scooped', (game, seats) => {
      for (let seat = 1; seat <= half; seat += 1) knockedOut(seats[seat], { eliminationConfirmed: true, eliminationType: 'scoop' });
    }]);
  }
  if (has('question')) {
    for (let seat = 1; seat <= count; seat += 1) {
      shots.push([`question-${seat}`, (game, seats) => {
        game.firstPlayerPosition = seat;
        knockedOut(seats[seat]);
      }, undefined, true]);
    }
    shots.push(['question-forced', (game, seats) => knockedOut(seats[1], { forceEliminated: true }), undefined, true]);
  }
  return shots;
}

/** Runs in the page: what of the card that is up does not fit. Rectangles are the screen's. */
const MEASURE = () => {
  const problems = [];
  const card = document.querySelector('.elimination-selection-card');
  if (!card) return ['no card is up'];
  const box = (el) => {
    const r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
  };
  const round = (r) => `${Math.round(r.left)},${Math.round(r.top)} to ${Math.round(r.right)},${Math.round(r.bottom)}`;
  const overlap = (a, b, slack = 0.5) => a.left < b.right - slack && b.left < a.right - slack && a.top < b.bottom - slack && b.top < a.bottom - slack;
  const inside = (a, b, slack = 0.5) => a.left >= b.left - slack && a.top >= b.top - slack && a.right <= b.right + slack && a.bottom <= b.bottom + slack;
  // What a line of text covers, not its block (a centred block is as wide as the card)
  const inkOf = (el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const rects = [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0);
    if (!rects.length) return box(el);
    return {
      left: Math.min(...rects.map((r) => r.left)), top: Math.min(...rects.map((r) => r.top)),
      right: Math.max(...rects.map((r) => r.right)), bottom: Math.max(...rects.map((r) => r.bottom)),
    };
  };
  const panel = box(card);
  const parts = [];
  card.querySelectorAll('.killer-btn-with-color').forEach((el, i) => parts.push([`answer ${i + 1} (${el.textContent.trim() || 'scoop'})`, box(el)]));
  const title = card.querySelector('.elimination-title');
  const prompt = card.querySelector('.elimination-prompt');
  if (title) parts.push(['the title', inkOf(title)]);
  if (prompt) parts.push(['the line under the title', inkOf(prompt)]);
  const revive = card.querySelector('.revive-btn-corner');
  if (revive) parts.push(['the revive button', box(revive)]);
  const seat = card.closest('.player-card');
  const marker = seat?.querySelector('.crown-badge');
  if (marker) parts.push(['the first-player marker', box(marker)]);

  for (const [name, r] of parts) {
    if (name === 'the first-player marker') continue;
    if (!inside(r, panel)) problems.push(`${name} is outside the card (${round(r)}; the card is ${round(panel)})`);
  }
  for (let a = 0; a < parts.length; a += 1) {
    for (let b = a + 1; b < parts.length; b += 1) {
      if (overlap(parts[a][1], parts[b][1])) problems.push(`${parts[a][0]} overlaps ${parts[b][0]}`);
    }
  }
  // The centre menu is a circle
  const hub = document.querySelector('.floating-menu-btn-wrapper');
  if (hub) {
    const h = hub.getBoundingClientRect();
    const cx = h.left + h.width / 2;
    const cy = h.top + h.height / 2;
    const radius = h.width / 2;
    for (const [name, r] of parts) {
      const dx = Math.max(r.left - cx, 0, cx - r.right);
      const dy = Math.max(r.top - cy, 0, cy - r.bottom);
      if (Math.hypot(dx, dy) < radius - 0.5) problems.push(`${name} is under the centre menu`);
    }
  }
  // A name cut down to nothing is not an answer anyone can read
  card.querySelectorAll('.killer-btn-with-color .killer-name').forEach((el) => {
    if (el.getBoundingClientRect().width < 12 && el.getBoundingClientRect().height < 12) problems.push(`the name ${el.textContent} has no room`);
  });
  return problems;
};

let failed = 0;
const browser = await launch();
try {
  for (const { width, height } of sizes) {
    const outDir = join(outRoot(flags), 'live-states', `${width}x${height}`);
    mkdirSync(outDir, { recursive: true });
    for (const count of counts) {
      for (const facing of facings) {
        for (const [name, change, act, measured] of shotsFor(count)) {
          const context = await browser.newContext({
            viewport: { width, height }, deviceScaleFactor: SCALE, isMobile: true, hasTouch: true, colorScheme: 'dark',
          });
          await context.addInitScript((saved) => {
            localStorage.setItem('mtg_guest_mode', 'true');
            localStorage.setItem('pwa-install-dismissed', 'true');
            localStorage.setItem('mtg_active_match', saved);
          }, JSON.stringify(savedGame(count, facing, change)));
          // Each seat arrives with a short animation of its own, and the ring of the centre menu
          // breathes for ever. Chrome draws a seat that has just been animated, and that ring's glow,
          // a fraction of a pixel differently from run to run, so the seats are told to arrive already
          // in place and the ring to hold still: what is shot is the table at rest, and two runs give
          // the same pixels.
          await context.addInitScript(() => {
            const still = () => {
              if (!document.head) return false;
              const style = document.createElement('style');
              style.textContent = '.player-slot, .floating-menu-btn::before { animation: none !important; }';
              document.head.append(style);
              return true;
            };
            if (!still()) {
              const watch = new MutationObserver(() => still() && watch.disconnect());
              watch.observe(document, { childList: true, subtree: true });
            }
          });
          const page = await heldPage(context, GAME_NIGHT);
          const advance = ticker(page, watchNetwork(page));
          try {
            await page.goto(`${base}/match-tracker`, { waitUntil: 'domcontentloaded' });
            await advance(1500);
            await page.evaluate(() => document.fonts.ready);
            await page.locator('.players-grid .player-slot').first().waitFor({ timeout: 10000 });
            if (act) await act(page, advance);
            await advance(500);
            const file = join(outDir, `${count}-${facing}-${name}.png`);
            await page.screenshot({ path: file, animations: 'disabled' });
            const problems = measured ? await page.evaluate(MEASURE) : [];
            failed += problems.length ? 1 : 0;
            console.log(`${problems.length ? 'FAIL' : 'ok  '}  ${width}x${height}  ${count} ${facing}  ${name}  ${file}`);
            for (const problem of problems) console.log(`        ${problem}`);
          } finally {
            await context.close();
          }
        }
      }
    }
  }
} finally {
  await browser.close();
}
if (failed) {
  console.log(`${failed} card${failed === 1 ? '' : 's'} did not fit`);
  process.exit(1);
}
