#!/usr/bin/env node
// The web app as an installed PWA: a production build, served as nginx serves it, checked in Chrome.
//
//   npm run build:web
//   tools/v2-check/stack.sh up 1                    # the seeded backend
//   node tools/v2-check/pwa.mjs --slot 1 [--dist apps/web/dist] [--port 6901] [--out dir] [--only name,...]
//
// A copy of the build is served on --port (default: the slot's native preview port, which must be
// free) with /api passed on to the slot's backend, and each check runs in a fresh browser profile:
//
//   manifest     manifest.json: name PodPal, colours, every icon there at its declared size, one maskable
//   ios          apple-touch-icon at 180px, the home-screen title, and a launch picture for every iPhone size
//                in night and day, each at that screen's pixel size (files only: nothing here runs iOS)
//   installable  Chrome's own checks: Page.getAppManifest has no errors, Page.getInstallabilityErrors is empty
//   worker       the service worker registers and precaches the shell (index.html, script, styles) and both fonts
//   launch       night and day: with the app's script held back, the first frame Chrome paints and every
//                frame after it is the knot on the canvas; no frame of another colour comes first
//   offline      a signed-in player: the connection lost while the app is open keeps the pod on screen;
//                opened cold with no connection the shell loads from the precache, in Offline mode
//   quickplay    offline, cold: Quick Play opens, a game starts and life totals change
//   queue        a game saved offline is queued; two "online" events together post it once
//   metered      on a metered connection a queued game waits for the banner's Sync now, then syncs once
//   update       a changed build put in place of the old one: the update banner is offered, and
//                pressing it loads the new build
//
// Pictures go to <out>/pwa/. Prints one line per check and exits 1 if any failed.
import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { HERE, REPO, imageSize, list, outRoot, parseArgs, slotSettings, usage } from './lib.mjs';

const { flags } = parseArgs();
if (flags.help) {
  console.log(usage(import.meta.url));
  process.exit(0);
}
const slot = slotSettings(flags.slot ?? 0);
const dist = resolve(flags.dist || join(REPO, 'apps/web/dist'));
if (!existsSync(join(dist, 'sw.js'))) throw new Error(`${dist} has no sw.js: run npm run build:web first`);
const port = Number(flags.port || new URL(slot.native_url).port);
const origin = `http://127.0.0.1:${port}`;
const api = slot.backend_url || `http://127.0.0.1:${7900 + Number(slot.slot)}`;
const outDir = join(outRoot(flags), 'pwa');
mkdirSync(outDir, { recursive: true });
const only = list(flags.only);
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

const tokens = readFileSync(join(REPO, 'packages/tokens/tokens.css'), 'utf8');
const canvases = [...tokens.matchAll(/--color-bg-canvas:\s*([^;]+);/g)].map((m) => m[1].trim().toLowerCase());
const CANVAS = { night: canvases[0], day: canvases[1] };
const rgb = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));

// --- the site: a copy of the build, so the update check can change it ---
const site = mkdtempSync(join(tmpdir(), 'podpal-pwa-'));
cpSync(dist, site, { recursive: true });
const server = spawn('node', [join(HERE, 'serve-static.mjs'), site, String(port), api], { stdio: 'ignore' });
const profiles = [];
function cleanUp() {
  server.kill();
  for (const dir of [site, ...profiles]) rmSync(dir, { recursive: true, force: true });
}
process.on('exit', cleanUp);
process.on('SIGINT', () => process.exit(130));

async function up() {
  for (let tries = 0; tries < 50; tries += 1) {
    if (await fetch(`${origin}/manifest.json`).then((r) => r.ok, () => false)) return;
    await sleep(100);
  }
  throw new Error(`nothing answered on ${origin}: is the port free?`);
}

/** A browser profile of its own, as a phone that has never opened the app. */
async function profile({ theme = 'night', landscape = false } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'podpal-pwa-profile-'));
  profiles.push(dir);
  const context = await chromium.launchPersistentContext(dir, {
    executablePath: CHROME,
    viewport: landscape ? { width: 844, height: 390 } : { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    colorScheme: theme === 'day' ? 'light' : 'dark',
  });
  await context.addInitScript(() => localStorage.setItem('pwa-install-dismissed', 'true'));
  return context;
}

async function devLogin() {
  const response = await fetch(`${api}/api/auth/dev/login`, { method: 'POST' });
  if (!response.ok) throw new Error(`dev login at ${api} answered ${response.status}`);
  return response.json();
}
const asPlayer = (context, session) =>
  context.addInitScript((s) => {
    localStorage.setItem('mtg_auth_token', s.access_token);
    if (s.refresh_token) localStorage.setItem('mtg_refresh_token', s.refresh_token);
  }, session);
const get = async (session, path) => {
  const response = await fetch(`${api}/api${path}`, { headers: { Authorization: `Bearer ${session.access_token}` } });
  if (!response.ok) throw new Error(`GET /api${path} answered ${response.status}`);
  return response.json();
};

/** Resolves once the service worker controls the page and its precache is filled. */
async function workerReady(page) {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    for (let tries = 0; tries < 100; tries += 1) {
      const names = await caches.keys();
      const precache = names.find((name) => name.includes('precache'));
      if (precache && (await (await caches.open(precache)).keys()).length > 3) return;
      await new Promise((done) => setTimeout(done, 100));
    }
    throw new Error('the precache never filled');
  });
  // The first visit is not controlled (the worker does not claim clients): the next load is
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 15000 });
}

/** A finished three-player game of real players and decks, as the tracker keeps one, ready to save. */
async function finishedGame(session) {
  const [players, decks] = [await get(session, '/players/'), await get(session, '/decks/')];
  const seat = (position, playerName, deckName) => {
    const player = players.find((p) => p.name === playerName);
    const deck = decks.find((d) => d.name === deckName);
    return { position, playerId: player.id, playerName, deckId: deck.id, deckName, commanderName: deck.commander, commanderImageUrl: deck.commander_image_url, isGuest: false };
  };
  const alive = { life: 20, eliminated: false, eliminatedAt: null, revived: false, forceEliminated: false, commanderDamage: {}, eliminationConfirmed: false };
  const out = (at, by) => ({ ...alive, life: 0, eliminated: true, eliminatedAt: at, eliminatedByPlayerId: by, eliminationType: 'kill', eliminationConfirmed: true });
  const theo = players.find((p) => p.name === 'Theo').id;
  return {
    playerCount: 3, layout: 'table', startingLife: 40, currentStep: 'winner', winnerPosition: 1, isQuickPlay: false,
    players: [seat(1, 'Theo', 'Hasty Fatties'), seat(2, 'Nathan', 'Ninja Tax'), seat(3, 'Jess', 'Death Taxes Twice')],
    // Each call is a different game: the queue drops a second copy of the same one
    gameState: { startTime: new Date(Date.now() - 3600e3).toISOString(), elapsedSeconds: 3000 + Math.floor(Math.random() * 600), firstPlayerPosition: 2, playerStates: { 1: alive, 2: out(Date.now() - 60e3, theo), 3: out(Date.now() - 120e3, theo) } },
  };
}

const QUEUED = () => new Promise((done, fail) => {
  const open = indexedDB.open('OfflineQueueDB');
  open.onerror = () => fail(open.error);
  open.onsuccess = () => {
    const count = open.result.transaction('queuedMatches').objectStore('queuedMatches').count();
    count.onsuccess = () => done(count.result);
  };
});

const checks = {
  async manifest() {
    const manifest = await (await fetch(`${origin}/manifest.json`)).json();
    const notes = [];
    if (manifest.name !== 'PodPal' || manifest.short_name !== 'PodPal') throw new Error(`name is ${manifest.name} / ${manifest.short_name}`);
    if (manifest.background_color.toLowerCase() !== CANVAS.night) throw new Error(`background_color ${manifest.background_color} is not the night canvas ${CANVAS.night}`);
    if (manifest.theme_color.toLowerCase() !== CANVAS.night) throw new Error(`theme_color ${manifest.theme_color} is not the night canvas ${CANVAS.night}`);
    for (const icon of manifest.icons) {
      const file = join(site, icon.src);
      if (!existsSync(file)) throw new Error(`${icon.src} is missing`);
      const { width, height } = imageSize(file);
      if (`${width}x${height}` !== icon.sizes) throw new Error(`${icon.src} is ${width}x${height}, declared ${icon.sizes}`);
      notes.push(`${icon.sizes} ${icon.purpose}`);
    }
    for (const purpose of ['any', 'maskable']) {
      for (const size of ['192x192', '512x512']) {
        if (!manifest.icons.some((icon) => icon.purpose === purpose && icon.sizes === size)) throw new Error(`no ${purpose} icon at ${size}`);
      }
    }
    return `PodPal, display ${manifest.display}, ${manifest.background_color}; icons ${notes.join(', ')}`;
  },

  async ios() {
    const html = readFileSync(join(site, 'index.html'), 'utf8');
    const meta = (name) => new RegExp(`<meta name="${name}" content="([^"]*)"`).exec(html)?.[1];
    if (meta('apple-mobile-web-app-capable') !== 'yes') throw new Error('no apple-mobile-web-app-capable');
    if (meta('apple-mobile-web-app-title') !== 'PodPal') throw new Error(`apple-mobile-web-app-title is ${meta('apple-mobile-web-app-title')}`);
    const icon = /<link rel="apple-touch-icon" href="([^"]+)"/.exec(html)?.[1];
    if (!icon || !existsSync(join(site, icon))) throw new Error('no apple-touch-icon');
    const iconSize = imageSize(join(site, icon));
    if (iconSize.width !== 180 || iconSize.height !== 180) throw new Error(`apple-touch-icon is ${iconSize.width}x${iconSize.height}, not 180x180`);
    const links = [...html.matchAll(/<link rel="apple-touch-startup-image" media="([^"]+)" href="([^"]+)"/g)];
    if (links.length === 0) throw new Error('no apple-touch-startup-image');
    const schemes = { dark: 0, light: 0 };
    for (const [, media, href] of links) {
      const [, width, height, ratio, scheme] = /device-width: (\d+)px\) and \(device-height: (\d+)px\) and \(-webkit-device-pixel-ratio: (\d)\).*prefers-color-scheme: (\w+)/.exec(media) ?? [];
      const file = join(site, href);
      if (!existsSync(file)) throw new Error(`${href} is missing`);
      const size = imageSize(file);
      if (size.width !== width * ratio || size.height !== height * ratio) throw new Error(`${href} is ${size.width}x${size.height}; ${width}x${height} at ${ratio}x needs ${width * ratio}x${height * ratio}`);
      schemes[scheme] += 1;
    }
    if (schemes.dark !== schemes.light) throw new Error(`${schemes.dark} night and ${schemes.light} day launch pictures`);
    return `apple-touch-icon 180x180; status bar ${meta('apple-mobile-web-app-status-bar-style')}; ${schemes.dark} iPhone sizes with a launch picture in night and in day, each at its screen's pixel size`;
  },

  async installable() {
    const context = await profile();
    try {
      const page = context.pages()[0] ?? (await context.newPage());
      await page.goto(`${origin}/login`, { waitUntil: 'load' });
      await workerReady(page);
      const cdp = await context.newCDPSession(page);
      const manifest = await cdp.send('Page.getAppManifest');
      if (manifest.errors?.length) throw new Error(`manifest errors: ${JSON.stringify(manifest.errors)}`);
      if (!manifest.url?.endsWith('/manifest.json')) throw new Error(`Chrome found no manifest (${manifest.url})`);
      const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
      if (installabilityErrors.length) throw new Error(`installability errors: ${JSON.stringify(installabilityErrors)}`);
      return 'Page.getAppManifest: no errors; Page.getInstallabilityErrors: none';
    } finally {
      await context.close();
    }
  },

  async worker() {
    const context = await profile();
    try {
      const page = context.pages()[0] ?? (await context.newPage());
      await page.goto(`${origin}/login`, { waitUntil: 'load' });
      await workerReady(page);
      const cached = await page.evaluate(async () => {
        const urls = [];
        for (const name of await caches.keys()) {
          if (!name.includes('precache')) continue;
          for (const request of await (await caches.open(name)).keys()) urls.push(new URL(request.url).pathname);
        }
        return urls;
      });
      const need = { 'index.html': /^\/index\.html$/, script: /^\/assets\/.*\.js$/, styles: /^\/assets\/.*\.css$/, Archivo: /Archivo-latin\.woff2$/, Eczar: /Eczar-latin\.woff2$/, manifest: /^\/manifest\.json$/, 'an icon': /^\/icons\/icon-192x192\.png$/ };
      const missing = Object.entries(need).filter(([, pattern]) => !cached.some((url) => pattern.test(url))).map(([name]) => name);
      if (missing.length) throw new Error(`not precached: ${missing.join(', ')} (precached: ${cached.join(' ')})`);
      return `registered and in control; ${cached.length} files precached, among them the shell and both fonts`;
    } finally {
      await context.close();
    }
  },

  async launch() {
    const notes = [];
    for (const theme of ['night', 'day']) {
      const context = await profile({ theme });
      try {
        const page = context.pages()[0] ?? (await context.newPage());
        // The app's own script never arrives: whatever is on screen is the page's launch screen alone
        let release = () => {};
        const held = new Promise((done) => { release = done; });
        await page.route(/\/assets\/.*\.js$/, async (route) => { await held; await route.continue(); });
        const cdp = await context.newCDPSession(page);
        const frames = [];
        cdp.on('Page.screencastFrame', (frame) => {
          frames.push(frame.data);
          cdp.send('Page.screencastFrameAck', { sessionId: frame.sessionId }).catch(() => {});
        });
        // Start from a page of a colour the app never draws: frames still showing it are the old
        // page, and any other frame that is not the canvas is a flash before the launch screen
        await page.goto('data:text/html,<body style="margin:0;background:rgb(255,0,255)"></body>');
        await sleep(300);
        await cdp.send('Page.startScreencast', { format: 'png', everyNthFrame: 1 });
        await page.goto(`${origin}/`, { waitUntil: 'commit' });
        await page.waitForSelector('#launch', { state: 'visible', timeout: 10000 });
        await sleep(1200);
        const still = join(outDir, `launch.${theme}.png`);
        await page.screenshot({ path: still });
        const knot = await page.evaluate(() => {
          const el = document.querySelector('#launch .play-loading__knot');
          const box = el?.getBoundingClientRect();
          return { width: box?.width ?? 0, background: getComputedStyle(document.querySelector('#launch')).backgroundColor, word: document.querySelector('#launch .play-loading__word')?.textContent };
        });
        await cdp.send('Page.stopScreencast');
        release();
        // Every frame Chrome painted: its corners must be the canvas (the first paint is not white or black)
        const want = rgb(CANVAS[theme]);
        const corners = await page.evaluate(async (pngs) => {
          const out = [];
          for (const data of pngs) {
            const image = new Image();
            image.src = `data:image/png;base64,${data}`;
            await image.decode();
            const canvas = document.createElement('canvas');
            canvas.width = image.naturalWidth;
            canvas.height = image.naturalHeight;
            const context2d = canvas.getContext('2d');
            context2d.drawImage(image, 0, 0);
            const at = (x, y) => [...context2d.getImageData(x, y, 1, 1).data.slice(0, 3)];
            out.push([at(4, 4), at(canvas.width - 5, 4), at(4, canvas.height - 5), at(canvas.width - 5, canvas.height - 5)]);
          }
          return out;
        }, frames);
        const isOld = (frame) => frame.every(([r, g, b]) => r > 250 && g < 5 && b > 250);
        const mine = corners.filter((frame) => !isOld(frame));
        const off = mine.findIndex((frame) => frame.some((pixel) => pixel.some((channel, i) => Math.abs(channel - want[i]) > 3)));
        if (mine.length === 0) throw new Error(`${theme}: Chrome painted no frame of the app`);
        if (off >= 0) throw new Error(`${theme}: frame ${off + 1} of ${mine.length} is not the canvas ${CANVAS[theme]}: corners ${JSON.stringify(mine[off])}`);
        if (!(knot.width > 100) || knot.word !== 'PodPal') throw new Error(`${theme}: the launch screen has no knot or wordmark (${JSON.stringify(knot)})`);
        notes.push(`${theme}: ${mine.length} frames, all on ${CANVAS[theme]}, knot ${Math.round(knot.width)}px`);
      } finally {
        await context.close();
      }
    }
    return notes.join('; ');
  },

  async offline() {
    const session = await devLogin();
    const context = await profile();
    try {
      await asPlayer(context, session);
      const page = context.pages()[0] ?? (await context.newPage());
      await page.goto(`${origin}/`, { waitUntil: 'load' });
      await page.getByText('Thursday Night Magic').first().waitFor({ timeout: 20000 });
      await workerReady(page);
      await page.getByText('Thursday Night Magic').first().waitFor({ timeout: 20000 });
      await sleep(1500); // the visit's own requests settle into the caches

      // The connection drops while the app is open: the pod stays on screen under a banner
      await context.setOffline(true);
      await page.evaluate(() => window.dispatchEvent(new Event('offline')));
      await page.getByText("You're offline").waitFor({ timeout: 5000 });
      await page.screenshot({ path: join(outDir, 'offline-while-open.png') });
      if (!(await page.getByText('Thursday Night Magic').first().isVisible())) throw new Error('with the connection lost the open app dropped the pod');

      // The app is opened with no connection. A signed-in player starts in Offline mode (the session
      // is kept for when the network is back): contexts/AuthContext.tsx, as production does today.
      const failures = [];
      page.on('requestfailed', (request) => failures.push(new URL(request.url()).pathname));
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.locator('#root > *').first().waitFor({ timeout: 15000 });
      await page.getByText('Quick game', { exact: true }).waitFor({ timeout: 15000 });
      await page.screenshot({ path: join(outDir, 'offline-cold.png') });
      const text = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 200));
      const kept = await page.evaluate(() => localStorage.getItem('mtg_auth_token') !== null);
      const fonts = await page.evaluate(() => document.fonts.ready.then(() => [...new Set([...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family))]));
      const missing = [...new Set(failures)].filter((path) => !path.startsWith('/api/'));
      if (missing.length) throw new Error(`opened offline, these did not load: ${missing.join(' ')}`);
      if (!kept) throw new Error('opening offline threw the session away');
      return `connection lost while open: the pod stays, "You're offline" shows. Opened cold with no connection: the shell loads from the precache (fonts ${fonts.join(', ')}), in Offline mode: "${text}"; the session is kept`;
    } finally {
      await context.close();
    }
  },

  async quickplay() {
    const context = await profile({ landscape: true });
    try {
      const page = context.pages()[0] ?? (await context.newPage());
      await page.goto(`${origin}/login`, { waitUntil: 'load' });
      await workerReady(page);
      await context.setOffline(true);
      const failures = [];
      page.on('requestfailed', (request) => failures.push(new URL(request.url()).pathname));
      await page.evaluate(() => localStorage.setItem('mtg_guest_mode', 'true'));
      await page.goto(`${origin}/match-tracker?mode=quick`, { waitUntil: 'domcontentloaded' });
      await page.getByRole('button', { name: 'Start', exact: true }).click({ timeout: 15000 });
      const seats = page.locator('.players-grid .player-slot');
      await seats.first().waitFor({ timeout: 10000 });
      await seats.nth(0).click();
      await sleep(1200);
      for (let i = 0; i < 3; i += 1) {
        await seats.nth(0).locator('.life-btn-left').click();
        await sleep(150);
      }
      await sleep(1500);
      const lives = (await page.locator('.players-grid .player-slot .life-total').allInnerTexts()).map((t) => t.trim());
      await page.screenshot({ path: join(outDir, 'offline-quickplay.png') });
      if (lives.join() !== '37,40,40,40') throw new Error(`life totals are ${lives.join(', ')}, not 37, 40, 40, 40`);
      const logo = await page.evaluate(() => { const img = document.querySelector('.floating-menu-btn img'); return img ? img.complete && img.naturalWidth > 0 : null; });
      if (logo === false) throw new Error('the centre menu\'s picture did not load offline');
      return `offline: 4-player game started, seat 1 at 37; requests that failed: ${[...new Set(failures)].join(' ') || 'none'}`;
    } finally {
      await context.close();
    }
  },

  async queue() {
    const session = await devLogin();
    const game = await finishedGame(session);
    const before = (await get(session, '/matches/recent?limit=200')).length;
    const context = await profile({ landscape: true });
    try {
      await asPlayer(context, session);
      const page = context.pages()[0] ?? (await context.newPage());
      await page.goto(`${origin}/`, { waitUntil: 'load' });
      await workerReady(page);
      const posts = [];
      page.on('request', (request) => { if (request.method() === 'POST' && /\/api\/matches\/?$/.test(new URL(request.url()).pathname)) posts.push(request.url()); });
      await context.setOffline(true);
      await page.evaluate((saved) => localStorage.setItem('mtg_active_match', saved), JSON.stringify(game));
      await page.goto(`${origin}/match-tracker`, { waitUntil: 'domcontentloaded' });
      await page.getByRole('button', { name: 'Save', exact: true }).click({ timeout: 15000 });
      await sleep(1500);
      const queued = await page.evaluate(QUEUED);
      await page.screenshot({ path: join(outDir, 'queue-offline.png') });
      if (queued !== 1) throw new Error(`${queued} games are queued after saving offline, not 1`);
      const postsOffline = posts.length;
      // The network returns, and the browser says so twice at once
      await context.setOffline(false);
      await page.evaluate(() => { window.dispatchEvent(new Event('online')); window.dispatchEvent(new Event('online')); });
      let left = 1;
      for (let tries = 0; tries < 100 && left > 0; tries += 1) {
        await sleep(200);
        left = await page.evaluate(QUEUED);
      }
      await sleep(1500);
      const after = (await get(session, '/matches/recent?limit=200')).length;
      const sent = posts.length - postsOffline;
      if (left !== 0) throw new Error(`the queue still holds ${left} after the network returned`);
      if (after - before !== 1 || sent !== 1) throw new Error(`the game was posted ${sent} times and the pod has ${after - before} more games; both should be 1`);
      return `saved offline: 1 queued, nothing sent; back online with two "online" events: posted once, the pod has 1 more game, queue empty`;
    } finally {
      await context.close();
    }
  },

  async metered() {
    const session = await devLogin();
    const game = await finishedGame(session);
    const before = (await get(session, '/matches/recent?limit=200')).length;
    const context = await profile({ landscape: true });
    try {
      await asPlayer(context, session);
      // A phone on mobile data with Data Saver on (the Network Information API, where a browser has it)
      await context.addInitScript(() => {
        Object.defineProperty(Navigator.prototype, 'connection', { configurable: true, get: () => ({ saveData: true, effectiveType: '4g', type: 'cellular', addEventListener() {}, removeEventListener() {} }) });
      });
      const page = context.pages()[0] ?? (await context.newPage());
      await page.goto(`${origin}/`, { waitUntil: 'load' });
      await workerReady(page);
      await context.setOffline(true);
      await page.evaluate((saved) => localStorage.setItem('mtg_active_match', saved), JSON.stringify(game));
      await page.goto(`${origin}/match-tracker`, { waitUntil: 'domcontentloaded' });
      await page.getByRole('button', { name: 'Save', exact: true }).click({ timeout: 15000 });
      await sleep(1500);
      if ((await page.evaluate(QUEUED)) !== 1) throw new Error('the game saved offline is not in the queue');
      await context.setOffline(false);
      await page.evaluate(() => window.dispatchEvent(new Event('online')));
      await sleep(4000);
      const held = await page.evaluate(QUEUED);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(`${origin}/`, { waitUntil: 'load' });
      const sync = page.getByRole('button', { name: 'Sync now' });
      await sync.waitFor({ timeout: 15000 });
      await page.screenshot({ path: join(outDir, 'metered-banner.png') });
      const words = await sync.evaluate((el) => el.parentElement.innerText.replace(/\s+/g, ' ').trim());
      await sync.click();
      let left = 1;
      for (let tries = 0; tries < 100 && left > 0; tries += 1) {
        await sleep(200);
        left = await page.evaluate(QUEUED);
      }
      await sleep(1000);
      const after = (await get(session, '/matches/recent?limit=200')).length;
      if (held !== 1) throw new Error(`back online on a metered connection the queue holds ${held}; it should wait for Sync now`);
      if (left !== 0 || after - before !== 1) throw new Error(`after Sync now the queue holds ${left} and the pod has ${after - before} more games`);
      return `back online on a metered connection the game waits; home shows "${words}"; pressed: synced once`;
    } finally {
      await context.close();
    }
  },

  async update() {
    const session = await devLogin();
    const context = await profile();
    try {
      await asPlayer(context, session);
      const page = context.pages()[0] ?? (await context.newPage());
      await page.goto(`${origin}/`, { waitUntil: 'load' });
      await workerReady(page);
      await page.getByText('Thursday Night Magic').first().waitFor({ timeout: 20000 });
      // A new build over the old one: index.html changes, and so does the worker that lists it
      const index = readFileSync(join(site, 'index.html'), 'utf8').replace('</body>', '<!-- build two --></body>');
      writeFileSync(join(site, 'index.html'), index);
      const revision = createHash('md5').update(index).digest('hex');
      const worker = readFileSync(join(site, 'sw.js'), 'utf8');
      const changed = worker.replace(/(\{url:"index\.html",revision:")[^"]+(")/, `$1${revision}$2`);
      if (changed === worker) throw new Error('could not find index.html in sw.js to make a second build');
      writeFileSync(join(site, 'sw.js'), changed);
      await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.update());
      const banner = page.getByRole('button', { name: 'Update', exact: true });
      await banner.waitFor({ timeout: 20000 });
      await page.screenshot({ path: join(outDir, 'update-banner.png') });
      const words = await banner.evaluate((el) => (el.closest('[role="status"], [role="alert"], .pp-banner') ?? el.parentElement).innerText.replace(/\s+/g, ' ').trim());
      await Promise.all([page.waitForEvent('load', { timeout: 20000 }), banner.click()]);
      await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
      const html = await page.content();
      if (!html.includes('build two')) throw new Error('after pressing the banner the page is still the old build');
      return `banner: "${words}"; pressed: the new build loaded`;
    } finally {
      await context.close();
    }
  },
};

let failed = 0;
try {
  await up();
  for (const [name, check] of Object.entries(checks)) {
    if (only.length && !only.includes(name)) continue;
    try {
      console.log(`PASS  ${name}  ${await check()}`);
    } catch (error) {
      failed += 1;
      console.log(`FAIL  ${name}  ${error.message.split('\n')[0]}`);
    }
  }
} finally {
  cleanUp();
}
process.exit(failed ? 1 : 0);
