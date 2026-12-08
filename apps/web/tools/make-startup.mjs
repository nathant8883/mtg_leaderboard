#!/usr/bin/env node
// iOS launch pictures (apple-touch-startup-image): what an iPhone shows while an installed PWA
// starts. Without one that fits the phone exactly, iOS shows a blank screen until the page paints.
//
//   npm run build:web && node apps/web/tools/make-startup.mjs && npm run build:web
//
// Each picture is the app's own launch screen (the #launch block of index.html, drawn by the
// build's stylesheet with no script run) at one iPhone's size, in night and in day, so the page
// takes over from it without a jump. Run it again whenever the launch screen changes.
// Reads apps/web/dist (--dist for another build). Writes apps/web/public/splash/*.png and the
// <link> lines of apps/web/index.html between the "startup:start" and "startup:end" marks.
// Needs Chrome at /usr/bin/google-chrome (set CHROME for another) and the repo's playwright-core.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB = resolve(HERE, '..');
const at = process.argv.indexOf('--dist');
const DIST = resolve(at > 0 ? process.argv[at + 1] : join(WEB, 'dist'));
const SPLASH = join(WEB, 'public/splash');
if (!existsSync(join(DIST, 'index.html'))) throw new Error(`${DIST} has no index.html: run npm run build:web first`);

// Portrait screens of every iPhone that can install a PWA today: [width, height, pixel ratio] in CSS px
const PHONES = [
  [320, 568, 2], // SE (1st)
  [375, 667, 2], // 6s to 8, SE (2nd, 3rd)
  [414, 736, 3], // 6s Plus to 8 Plus
  [375, 812, 3], // X, XS, 11 Pro, 12 mini, 13 mini
  [414, 896, 2], // XR, 11
  [414, 896, 3], // XS Max, 11 Pro Max
  [390, 844, 3], // 12, 13, 14, 16e
  [428, 926, 3], // 12 Pro Max, 13 Pro Max, 14 Plus
  [393, 852, 3], // 14 Pro, 15, 15 Pro, 16
  [430, 932, 3], // 14 Pro Max, 15 Plus, 15 Pro Max, 16 Plus
  [402, 874, 3], // 16 Pro, 17, 17 Pro
  [440, 956, 3], // 16 Pro Max, 17 Pro Max
  [420, 912, 3], // Air
];
const THEMES = { night: 'dark', day: 'light' };
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.woff2': 'font/woff2', '.png': 'image/png', '.json': 'application/json' };

const origin = 'http://podpal.local';
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome' });
const links = [];
try {
  if (existsSync(SPLASH)) for (const old of readdirSync(SPLASH)) if (old.endsWith('.png')) rmSync(join(SPLASH, old));
  mkdirSync(SPLASH, { recursive: true });
  for (const [width, height, ratio] of PHONES) {
    for (const [theme, scheme] of Object.entries(THEMES)) {
      const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: ratio, colorScheme: scheme, isMobile: true });
      const page = await context.newPage();
      // The build's files, with no script: what is drawn is the launch screen alone
      await context.route(`${origin}/**`, (route) => {
        const path = new URL(route.request().url()).pathname;
        const file = join(DIST, path === '/' ? 'index.html' : path);
        if (extname(file) === '.js' || !existsSync(file) || !statSync(file).isFile()) return route.abort();
        return route.fulfill({ path: file, contentType: TYPES[extname(file)] ?? 'application/octet-stream' });
      });
      await page.goto(`${origin}/`, { waitUntil: 'load' });
      await page.evaluate(() => document.fonts.ready);
      const shown = await page.evaluate(() => {
        const launch = document.querySelector('#launch');
        return launch ? getComputedStyle(launch).display !== 'none' && document.documentElement.dataset.theme : null;
      });
      if (shown !== theme) throw new Error(`${width}x${height} ${theme}: the launch screen is not up (theme ${shown})`);
      const name = `launch-${width}x${height}@${ratio}x.${theme}.png`;
      await page.screenshot({ path: join(SPLASH, name), animations: 'disabled' });
      links.push(
        `    <link rel="apple-touch-startup-image" media="(device-width: ${width}px) and (device-height: ${height}px) and (-webkit-device-pixel-ratio: ${ratio}) and (orientation: portrait) and (prefers-color-scheme: ${scheme})" href="/splash/${name}" />`,
      );
      console.log(`${name}  ${statSync(join(SPLASH, name)).size} bytes`);
      await context.close();
    }
  }
} finally {
  await browser.close();
}

const indexPath = join(WEB, 'index.html');
const index = readFileSync(indexPath, 'utf8');
const marks = /(<!-- startup:start -->)[\s\S]*?(<!-- startup:end -->)/;
if (!marks.test(index)) throw new Error('apps/web/index.html has no startup:start / startup:end marks');
writeFileSync(indexPath, index.replace(marks, `$1\n${links.join('\n')}\n    $2`));
console.log(`index.html: ${links.length} apple-touch-startup-image links`);
