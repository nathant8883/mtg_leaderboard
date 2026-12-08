// Shared by the v2-check tools: arguments, slots, the browser, and a page that reads files as one origin.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

export const HERE = dirname(fileURLToPath(import.meta.url));
export const REPO = resolve(HERE, '../..');
export const STATE_ROOT = process.env.V2_STATE_DIR || '/tmp/podpal-v2-check';

/** The design folder: the repo's own copy when it has one, otherwise the design worktree. */
export const DESIGN_DIR =
  process.env.V2_DESIGN_DIR ||
  [join(REPO, 'docs/design/v2'), '/home/nturner/mtg_leaderboard-design/docs/design/v2'].find((dir) =>
    existsSync(join(dir, 'after')),
  );

export const PORTRAIT = { width: 390, height: 844 };
export const LANDSCAPE = { width: 844, height: 390 };
// Pixels per point; SHOTS_SCALE=3 for store screenshots
export const SCALE = Number(process.env.SHOTS_SCALE) || 2;

/** --flag value, --flag=value and bare --flag (true). Everything else is positional. */
export function parseArgs(argv = process.argv.slice(2)) {
  const flags = {};
  const positional = [];
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg.startsWith('--')) {
      positional.push(arg);
    } else if (arg.includes('=')) {
      flags[arg.slice(2, arg.indexOf('='))] = arg.slice(arg.indexOf('=') + 1);
    } else if (i + 1 < argv.length && (!argv[i + 1].startsWith('--') || /^-?\d+$/.test(argv[i + 1]))) {
      flags[arg.slice(2)] = argv[(i += 1)];
    } else {
      flags[arg.slice(2)] = true;
    }
  }
  return { flags, positional };
}

/** A tool's own header comment, as its --help. */
export function usage(url) {
  const lines = readFileSync(fileURLToPath(url), 'utf8').split('\n').slice(1);
  return lines.slice(0, lines.findIndex((line) => !line.startsWith('//'))).map((line) => line.replace(/^\/\/ ?/, '')).join('\n');
}

export const list = (value) => (value ? String(value).split(',').map((item) => item.trim()).filter(Boolean) : []);

/** What stack.sh recorded for a slot, or the slot's default ports when it wrote nothing. */
export function slotSettings(slot) {
  const file = join(STATE_ROOT, `slot-${slot}`, 'slot.env');
  const settings = { slot: String(slot) };
  if (existsSync(file)) {
    for (const line of readFileSync(file, 'utf8').split('\n')) {
      const at = line.indexOf('=');
      if (at > 0) settings[line.slice(0, at)] = line.slice(at + 1);
    }
  }
  settings.web_url ||= `http://127.0.0.1:${5900 + Number(slot)}`;
  settings.native_url ||= `http://127.0.0.1:${6900 + Number(slot)}`;
  return settings;
}

export function outRoot(flags) {
  return resolve(flags.out || join(HERE, 'out', `slot-${flags.slot ?? 0}`));
}

export function launch() {
  return chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome' });
}

const TYPES = {
  '.html': 'text/html', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif',
  '.svg': 'image/svg+xml', '.css': 'text/css', '.woff2': 'font/woff2',
};

/**
 * A page on a made-up origin whose URLs are files on disk: /file/<absolute path>.
 * Images drawn to a canvas stay readable (same origin), which file:// pages don't allow.
 */
export async function filePage(browser, { width = 1200, height = 800, scale = 1 } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale });
  const page = await context.newPage();
  const origin = 'http://v2-check.local';
  await context.route(`${origin}/**`, (route) => {
    const path = decodeURIComponent(new URL(route.request().url()).pathname);
    if (path === '/blank') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>v2-check</title>' });
    const file = path.replace(/^\/file/, '');
    if (!path.startsWith('/file/') || !existsSync(file)) return route.fulfill({ status: 404, body: 'not found' });
    return route.fulfill({ path: file, contentType: TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream' });
  });
  await page.goto(`${origin}/blank`);
  return { page, context, url: (file) => `${origin}/file${encodeURI(resolve(file))}` };
}

/** Pixel size of a PNG or JPEG, read from its header. */
export function imageSize(file) {
  const bytes = readFileSync(file);
  if (bytes.readUInt32BE(0) === 0x89504e47) return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  for (let at = 2; at < bytes.length; ) {
    const marker = bytes[at + 1];
    const length = bytes.readUInt16BE(at + 2);
    if (marker >= 0xc0 && marker <= 0xc3) return { width: bytes.readUInt16BE(at + 7), height: bytes.readUInt16BE(at + 5) };
    at += 2 + length;
  }
  throw new Error(`can't read the size of ${file}`);
}

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

/** A phone-sized browser context: 390x844, or 844x390 for landscape, at 2x, with touch. */
export function phoneContext(browser, { landscape = false, theme = 'night', size = null, reducedMotion = false } = {}) {
  // A size is given as a phone held upright; a landscape entry gets it turned
  const viewport = size ? (landscape ? { width: Math.max(size.width, size.height), height: Math.min(size.width, size.height) } : size) : landscape ? LANDSCAPE : PORTRAIT;
  const phone = viewport.width < 1000;
  return browser.newContext({
    viewport,
    deviceScaleFactor: SCALE,
    isMobile: phone,
    hasTouch: phone,
    colorScheme: theme === 'day' ? 'light' : 'dark',
    reducedMotion: reducedMotion ? 'reduce' : 'no-preference',
  });
}

/** "390x844" as { width, height } */
export function parseSize(text) {
  const [width, height] = String(text).split('x').map(Number);
  if (!(width > 0 && height > 0)) throw new Error(`a size is <width>x<height>, not ${text}`);
  return { width, height };
}

/**
 * A page whose clock (Date, timers, animation frames) stands still at `when` and only moves
 * when it is told to, so two runs see the same frames however long the network takes.
 */
export async function heldPage(context, when) {
  await context.clock.install({ time: new Date(when.getTime() - 1000) });
  const page = await context.newPage();
  await page.clock.pauseAt(when);
  return page;
}

/** Which requests are in flight, and when the page has gone quiet. */
export function watchNetwork(page) {
  const inflight = new Set();
  let changed = Date.now();
  page.on('request', (request) => {
    inflight.add(request);
    changed = Date.now();
  });
  const done = (request) => {
    if (inflight.delete(request)) changed = Date.now();
  };
  page.on('requestfinished', done);
  page.on('requestfailed', done);
  return {
    forget: done,
    /** Resolves true once nothing has been in flight for `idle` ms, false if that never happens. */
    async quiet(idle = 120, ceiling = 20000) {
      const started = Date.now();
      while (Date.now() - started < ceiling) {
        if (inflight.size === 0 && Date.now() - changed >= idle) return true;
        await sleep(20);
      }
      return false;
    },
    pending: () => [...inflight].map((request) => request.url()),
  };
}

const END_ANIMATIONS = () => {
  for (const animation of document.getAnimations()) {
    const end = animation.effect?.getComputedTiming().endTime;
    if (Number.isFinite(end) && animation.playState !== 'finished') animation.finish();
  }
};

export const TICK_MS = 250;

/**
 * Returns advance(ms): moves a held page's clock forward in ticks, letting requests finish after each.
 * CSS and Web Animations run on the browser's own timeline, not the clock we hold, so with `settle`
 * every animation that can end is ended on each tick and code waiting on one carries on.
 */
export function ticker(page, network, { settle = true } = {}) {
  return async function advance(ms) {
    for (let done = 0; done < ms; done += TICK_MS) {
      await page.clock.runFor(Math.min(TICK_MS, ms - done));
      if (settle) await page.evaluate(END_ANIMATIONS);
      await network.quiet(60, 5000);
    }
  };
}

