#!/usr/bin/env node
// Mock beside the Android app for every native shot, and one contact sheet per area.
//
//   node tools/v2-check/android/compare.mjs --slot 1 [--area home,me] [--only home,profile] [--theme night|day] [--out dir]
//
// Reads <out>/android/shots/manifest.json (written by android/shots.mjs) and the mock renders in the design
// folder's after/. Each side is drawn at its own size in dp: the mock at half its pixels (a 2x render of
// 390x844), the app at its pixels over the emulator's density (393x851 on the Pixel 5).
// Day shots sit beside the day mock where there is one, otherwise beside the night mock.
// Output: <out>/android/compare/<area>/<name>.<theme>.jpg and <out>/android/compare/<area>.jpg.
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DESIGN_DIR, SCALE, filePage, imageSize, launch, list, outRoot, parseArgs, usage } from '../lib.mjs';

const { flags } = parseArgs();
if (flags.help) {
  console.log(usage(import.meta.url));
  process.exit(0);
}

const root = join(outRoot(flags), 'android');
const manifestFile = join(root, 'shots', 'manifest.json');
if (!existsSync(manifestFile)) throw new Error(`no shots yet: ${manifestFile} (run android/shots.mjs first)`);
if (!DESIGN_DIR) throw new Error('design folder not found; set V2_DESIGN_DIR to the folder that holds after/');
const manifest = JSON.parse(readFileSync(manifestFile, 'utf8'));
const areas = list(flags.area);
const only = list(flags.only);
const themes = flags.theme && flags.theme !== 'both' ? list(flags.theme) : ['night', 'day'];
const shots = manifest.shots.filter(
  (shot) =>
    shot.file &&
    existsSync(join(root, shot.file)) &&
    themes.includes(shot.theme) &&
    (!areas.length || areas.includes(shot.area)) &&
    (!only.length || only.includes(shot.name)),
);

/** The mock render for a shot: after/<mock or name>.jpg, the -day one first for a day shot. None when "mock" is null. */
function mockFor(shot) {
  if (shot.mock === null || shot.mock === false) return null;
  const name = shot.mock ?? shot.name;
  const names = shot.theme === 'day' ? [`${name}-day.jpg`, `${name}.jpg`] : [`${name}.jpg`];
  return names.map((file) => join(DESIGN_DIR, 'after', file)).find(existsSync) ?? null;
}

const escape = (text) => String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const STYLE = `
  body { margin: 0; background: #15161a; color: #d7d8db; font: 13px/1.3 system-ui, sans-serif; }
  .pair { display: inline-flex; gap: 12px; padding: 12px; background: #15161a; }
  .pair.stacked { flex-direction: column; }
  figure { margin: 0; }
  figcaption { height: 32px; display: flex; gap: 8px; align-items: center; white-space: nowrap; overflow: hidden; }
  figcaption b { font-size: 11px; letter-spacing: .08em; padding: 2px 6px; border-radius: 3px; background: #2b2d33; color: #fff; }
  figcaption i { font-style: normal; color: #8b8e96; }
  img { display: block; background: #000; }
  .none { display: flex; align-items: center; justify-content: center; background: #1d1f24; color: #6f727a; }
  .sheet { display: flex; flex-wrap: wrap; gap: 8px; padding: 16px; align-items: flex-start; }
  .sheet h1 { flex: 0 0 100%; margin: 0 0 4px; font-size: 20px; color: #fff; }
  .sheet .pair { padding: 8px; border: 1px solid #2b2d33; border-radius: 6px; gap: 6px; }
`;

/** One labelled pair, both sides in dp times `zoom`; wide pictures go one above the other. */
function pairHtml(shot, url, zoom) {
  const mock = mockFor(shot);
  const app = join(root, shot.file);
  const appWidth = Math.round((shot.width / (shot.density || SCALE)) * zoom);
  const mockWidth = mock ? Math.round((imageSize(mock).width / SCALE) * zoom) : 0;
  const mockSide = mock
    ? `<img src="${url(mock)}" width="${mockWidth}">`
    : `<div class="none" style="width:${appWidth}px;height:${Math.round(appWidth / 2)}px">no mock</div>`;
  const stacked = Math.max(appWidth, mockWidth) > 500 * zoom;
  return `<div class="pair${stacked ? ' stacked' : ''}">
    <figure><figcaption><b>MOCK</b>${escape(mock ? mock.split('/').pop() : shot.name)}</figcaption>${mockSide}</figure>
    <figure><figcaption><b>ANDROID</b>${escape(shot.name)} · ${shot.theme} <i>${escape(shot.link ?? shot.path)}</i></figcaption><img src="${url(app)}" width="${appWidth}"></figure>
  </div>`;
}

async function render(page, html, file, locator) {
  await page.setContent(`<!doctype html><meta charset="utf-8"><style>${STYLE}</style>${html}`);
  await page.evaluate(() => Promise.all([...document.images].map((img) => img.decode().catch(() => null))));
  const options = { path: file, type: 'jpeg', quality: 90 };
  if (locator) await page.locator(locator).first().screenshot(options);
  else await page.screenshot({ ...options, fullPage: true });
}

const browser = await launch();
const outDir = join(root, 'compare');

// Side by sides, a dp drawn as two pixels (the size the mocks were rendered at)
const full = await filePage(browser, { width: 2600, height: 900, scale: 2 });
for (const shot of shots) {
  mkdirSync(join(outDir, shot.area), { recursive: true });
  const file = join(outDir, shot.area, `${shot.name}.${shot.theme}.jpg`);
  await render(full.page, pairHtml(shot, full.url, 1), file, '.pair');
  console.log(`pair   ${file}${mockFor(shot) ? '' : '  (no mock)'}`);
}
await full.context.close();

// One sheet per area, every pair small
const sheet = await filePage(browser, { width: 1720, height: 900, scale: 1 });
for (const area of [...new Set(shots.map((shot) => shot.area))]) {
  const cells = shots.filter((shot) => shot.area === area).map((shot) => pairHtml(shot, sheet.url, 0.5));
  const file = join(outDir, `${area}.jpg`);
  await render(sheet.page, `<div class="sheet"><h1>${escape(area)} · Android</h1>${cells.join('')}</div>`, file);
  console.log(`sheet  ${file}`);
}
await sheet.context.close();
await browser.close();
