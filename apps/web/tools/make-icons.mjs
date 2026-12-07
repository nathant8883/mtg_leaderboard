#!/usr/bin/env node
// The PWA's icons and the launch screen's knot, made from the mark.
//
//   node apps/web/tools/make-icons.mjs
//
// Source: apps/web/tools/knot.png (the design's art/logo.png: the knot on a clear background).
// Graphite is read from the tokens (packages/tokens/tokens.css, the night canvas).
// Writes, under apps/web/public/icons/:
//   icon-192x192.png, icon-512x512.png          the knot on graphite ("any")
//   maskable-192x192.png, maskable-512x512.png  the same with the knot inside the safe zone
//   apple-touch-icon.png                        180px, for an iPhone's home screen
// and rewrites the knot that apps/web/index.html carries inline for the launch screen
// (the --play-knot line between the "knot:start" and "knot:end" marks).
// Needs Chrome at /usr/bin/google-chrome (set CHROME for another) and the repo's playwright-core.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB = resolve(HERE, '..');
const REPO = resolve(WEB, '../..');
const ICONS = join(WEB, 'public/icons');

const tokens = readFileSync(join(REPO, 'packages/tokens/tokens.css'), 'utf8');
const graphite = /--color-bg-canvas:\s*([^;]+);/.exec(tokens)?.[1].trim();
if (!graphite) throw new Error('no --color-bg-canvas in packages/tokens/tokens.css');

const knot = `data:image/png;base64,${readFileSync(join(HERE, 'knot.png')).toString('base64')}`;

// [file, size in px, how much of the icon the knot spans]
const ICON_SET = [
  ['icon-192x192.png', 192, 0.74],
  ['icon-512x512.png', 512, 0.74],
  // A maskable icon is cropped to any shape inside a circle 80% across: the knot stays well within it
  ['maskable-192x192.png', 192, 0.58],
  ['maskable-512x512.png', 512, 0.58],
  ['apple-touch-icon.png', 180, 0.7],
];
// The launch screen draws the knot 168px across; this covers a 2x screen and a little more
const LAUNCH_PX = 384;

const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome' });
try {
  const page = await browser.newPage({ viewport: { width: 600, height: 600 }, deviceScaleFactor: 1 });
  await page.setContent(`<!doctype html><html><body style="margin:0"><canvas id="c"></canvas></body></html>`);

  // The mark's own box inside its picture, so every icon centres and sizes the knot itself
  const made = await page.evaluate(
    async ({ knot, graphite, set, launchPx }) => {
      const image = new Image();
      image.src = knot;
      await image.decode();
      const probe = document.createElement('canvas');
      probe.width = image.naturalWidth;
      probe.height = image.naturalHeight;
      const probeContext = probe.getContext('2d');
      probeContext.drawImage(image, 0, 0);
      const { data, width, height } = probeContext.getImageData(0, 0, probe.width, probe.height);
      let left = width, top = height, right = 0, bottom = 0;
      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          if (data[(y * width + x) * 4 + 3] > 8) {
            if (x < left) left = x;
            if (x > right) right = x;
            if (y < top) top = y;
            if (y > bottom) bottom = y;
          }
        }
      }
      const box = { x: left, y: top, w: right - left + 1, h: bottom - top + 1 };

      const draw = (size, span, background) => {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const context = canvas.getContext('2d');
        context.imageSmoothingQuality = 'high';
        if (background) {
          context.fillStyle = background;
          context.fillRect(0, 0, size, size);
        }
        const scale = (size * span) / Math.max(box.w, box.h);
        const w = box.w * scale;
        const h = box.h * scale;
        context.drawImage(image, box.x, box.y, box.w, box.h, (size - w) / 2, (size - h) / 2, w, h);
        return canvas;
      };

      const icons = set.map(([file, size, span]) => [file, draw(size, span, graphite).toDataURL('image/png')]);
      // The launch knot keeps the picture's own margins, so it sits as the design's logo.png does
      const launch = document.createElement('canvas');
      launch.width = launchPx;
      launch.height = launchPx;
      const launchContext = launch.getContext('2d');
      launchContext.imageSmoothingQuality = 'high';
      launchContext.drawImage(image, 0, 0, launchPx, launchPx);
      return { box, icons, launch: launch.toDataURL('image/webp', 0.92) };
    },
    { knot, graphite, set: ICON_SET, launchPx: LAUNCH_PX },
  );

  for (const [file, dataUrl] of made.icons) {
    const bytes = Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');
    writeFileSync(join(ICONS, file), bytes);
    console.log(`${file}  ${bytes.length} bytes`);
  }

  const indexPath = join(WEB, 'index.html');
  const index = readFileSync(indexPath, 'utf8');
  const marks = /(\/\* knot:start \*\/)[\s\S]*?(\/\* knot:end \*\/)/;
  if (!marks.test(index)) throw new Error('apps/web/index.html has no knot:start / knot:end marks');
  writeFileSync(indexPath, index.replace(marks, `$1 --play-knot: url(${made.launch}); $2`));
  console.log(`index.html launch knot  ${made.launch.length} characters (${LAUNCH_PX}px webp)`);
  console.log(`knot box in its picture: ${JSON.stringify(made.box)}; graphite ${graphite}`);
} finally {
  await browser.close();
}
