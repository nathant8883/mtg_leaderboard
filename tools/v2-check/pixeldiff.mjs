#!/usr/bin/env node
// How many pixels differ between two PNGs, and a picture of where.
//
//   node tools/v2-check/pixeldiff.mjs a.png b.png [--out diff.png] [--tolerance 0]
//
// Prints one JSON line. Exits 0 when the pictures are identical, 1 when they differ.
// --tolerance is the largest per-channel difference (0-255) still counted as the same pixel.
// The diff picture is the first image dimmed to grey with every differing pixel in magenta.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { filePage, launch, parseArgs } from './lib.mjs';

const { flags, positional } = parseArgs();
if (flags.help || positional.length !== 2) {
  console.log(readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 8).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'));
  process.exit(flags.help ? 0 : 2);
}
const [a, b] = positional.map((file) => resolve(file));
for (const file of [a, b]) if (!existsSync(file)) throw new Error(`no such file: ${file}`);
const out = resolve(flags.out || 'pixeldiff.png');
const tolerance = Number(flags.tolerance ?? 0);

const browser = await launch();
const { page, url } = await filePage(browser);
const result = await page.evaluate(
  async ({ urlA, urlB, tolerance }) => {
    const load = async (src) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const canvas = Object.assign(document.createElement('canvas'), { width: img.naturalWidth, height: img.naturalHeight });
      const context = canvas.getContext('2d', { willReadFrequently: true });
      context.drawImage(img, 0, 0);
      return { width: canvas.width, height: canvas.height, data: context.getImageData(0, 0, canvas.width, canvas.height).data };
    };
    const [one, two] = [await load(urlA), await load(urlB)];
    const width = Math.max(one.width, two.width);
    const height = Math.max(one.height, two.height);
    const canvas = Object.assign(document.createElement('canvas'), { width, height });
    const context = canvas.getContext('2d');
    const picture = context.createImageData(width, height);
    let different = 0;
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const inOne = x < one.width && y < one.height;
        const inTwo = x < two.width && y < two.height;
        const i = (y * one.width + x) * 4;
        const j = (y * two.width + x) * 4;
        let differs = !(inOne && inTwo); // a pixel only one picture has counts as different
        for (let c = 0; c < 4 && !differs; c += 1) differs = Math.abs(one.data[i + c] - two.data[j + c]) > tolerance;
        const o = (y * width + x) * 4;
        if (differs) {
          different += 1;
          picture.data.set([255, 0, 255, 255], o);
        } else {
          const grey = Math.round((one.data[i] * 0.299 + one.data[i + 1] * 0.587 + one.data[i + 2] * 0.114) * 0.35);
          picture.data.set([grey, grey, grey, 255], o);
        }
      }
    }
    context.putImageData(picture, 0, 0);
    return {
      width,
      height,
      sizes: [`${one.width}x${one.height}`, `${two.width}x${two.height}`],
      different,
      total: width * height,
      png: canvas.toDataURL('image/png').split(',')[1],
    };
  },
  { urlA: url(a), urlB: url(b), tolerance },
);
await browser.close();

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, Buffer.from(result.png, 'base64'));
delete result.png;
console.log(
  JSON.stringify({
    a,
    b,
    ...result,
    percent: Number(((result.different / result.total) * 100).toFixed(4)),
    tolerance,
    diff: out,
  }),
);
process.exit(result.different === 0 ? 0 : 1);
