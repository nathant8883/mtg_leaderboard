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
export const SCALE = 2;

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

