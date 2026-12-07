#!/usr/bin/env node
// The app's icons and its splash picture, made from the mark.
//
//   node apps/mobile/tools/make-icons.mjs
//
// Source: apps/mobile/assets/images/knot.png (the design's art/logo.png: the knot on a clear
// background, with the picture's own margin). Graphite is read from the tokens
// (packages/tokens/tokens.css, the night canvas). Writes, under apps/mobile/assets/images/:
//   icon.png                      1024, the knot on graphite: the app icon (iOS, and Android before 8)
//   android-icon-foreground.png   1024, the knot alone inside the adaptive icon's safe zone
//   android-icon-background.png   1024, graphite
//   android-icon-monochrome.png   1024, the knot's shape in one ink, for Android's themed icons
//   splash-icon.png               the knot as knot.png has it: the splash draws it 168 across
//   favicon.png                   48, the knot on graphite, for the browser preview's tab
// Needs Chrome at /usr/bin/google-chrome (set CHROME for another) and the repo's playwright-core.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const HERE = dirname(fileURLToPath(import.meta.url));
const MOBILE = resolve(HERE, '..');
const REPO = resolve(MOBILE, '../..');
const IMAGES = join(MOBILE, 'assets/images');

const tokens = readFileSync(join(REPO, 'packages/tokens/tokens.css'), 'utf8');
const graphite = /--color-bg-canvas:\s*([^;]+);/.exec(tokens)?.[1].trim();
if (!graphite) throw new Error('no --color-bg-canvas in packages/tokens/tokens.css');

const knot = `data:image/png;base64,${readFileSync(join(IMAGES, 'knot.png')).toString('base64')}`;

// [file, size in px, how much of the picture the knot spans, background, one ink]
const ICON_SET = [
  ['icon.png', 1024, 0.7, graphite, false],
  // An adaptive icon is 108dp with the middle 72dp always shown and masked to any shape: the knot keeps inside 66dp
  ['android-icon-foreground.png', 1024, 0.5, null, false],
  ['android-icon-background.png', 1024, 0, graphite, false],
  ['android-icon-monochrome.png', 1024, 0.5, null, true],
  ['favicon.png', 48, 0.84, graphite, false],
];

const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome' });
try {
  const page = await browser.newPage({ viewport: { width: 600, height: 600 }, deviceScaleFactor: 1 });
  await page.setContent(`<!doctype html><html><body style="margin:0"></body></html>`);

  const made = await page.evaluate(
    async ({ knot, set }) => {
      const image = new Image();
      image.src = knot;
      await image.decode();
      const probe = document.createElement('canvas');
      probe.width = image.naturalWidth;
      probe.height = image.naturalHeight;
      const probeContext = probe.getContext('2d');
      probeContext.drawImage(image, 0, 0);
      const { data, width, height } = probeContext.getImageData(0, 0, probe.width, probe.height);
      // The mark's own box inside its picture, so every icon centres and sizes the knot itself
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

      const draw = (size, span, background, oneInk) => {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const context = canvas.getContext('2d');
        context.imageSmoothingQuality = 'high';
        if (background) {
          context.fillStyle = background;
          context.fillRect(0, 0, size, size);
        }
        if (span > 0) {
          const scale = (size * span) / Math.max(box.w, box.h);
          const w = box.w * scale;
          const h = box.h * scale;
          context.drawImage(image, box.x, box.y, box.w, box.h, (size - w) / 2, (size - h) / 2, w, h);
        }
        if (oneInk) {
          // The knot's shape in one ink: its light parts (the ribbons and the signs in them) stay,
          // its dark parts (the disc behind the sun) are cut out, so the sun still reads
          const pixels = context.getImageData(0, 0, size, size);
          const d = pixels.data;
          for (let i = 0; i < d.length; i += 4) {
            const luma = (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255;
            const lit = Math.min(1, Math.max(0, (luma - 0.24) / 0.1));
            d[i] = 255;
            d[i + 1] = 255;
            d[i + 2] = 255;
            d[i + 3] = Math.round(d[i + 3] * lit);
          }
          context.putImageData(pixels, 0, 0);
        }
        return canvas.toDataURL('image/png');
      };

      return { box, icons: set.map(([file, size, span, background, oneInk]) => [file, draw(size, span, background, oneInk)]) };
    },
    { knot, set: ICON_SET },
  );

  for (const [file, dataUrl] of made.icons) {
    const bytes = Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');
    writeFileSync(join(IMAGES, file), bytes);
    console.log(`${file}  ${bytes.length} bytes`);
  }
  // The splash is the picture itself: the loading screen draws the same file at the same size over it
  writeFileSync(join(IMAGES, 'splash-icon.png'), readFileSync(join(IMAGES, 'knot.png')));
  console.log('splash-icon.png  = knot.png');
  console.log(`knot box in its picture: ${JSON.stringify(made.box)}; graphite ${graphite}`);
} finally {
  await browser.close();
}
