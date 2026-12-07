# PWA icons

The knot on graphite, made from the mark by `apps/web/tools/make-icons.mjs` (run it from the
repo root: `node apps/web/tools/make-icons.mjs`). Do not edit the PNGs by hand.

| File | For |
|---|---|
| `icon-192x192.png`, `icon-512x512.png` | `manifest.json`, purpose `any`; the 512 is also what Android draws on its launch screen |
| `maskable-192x192.png`, `maskable-512x512.png` | `manifest.json`, purpose `maskable`: the knot sits inside the safe zone so any launcher shape can crop it |
| `apple-touch-icon.png` | 180px, an iPhone's home screen (`index.html`) |

The source is `apps/web/tools/knot.png`, the design's `art/logo.png`. Graphite is read from the
tokens. The same run rewrites the knot `index.html` carries for the launch screen.

`public/manifest.json` is the app's one manifest; the PWA plugin in `vite.config.ts` writes none.

## iOS launch pictures

`public/splash/launch-<width>x<height>@<ratio>x.<night|day>.png` are what an iPhone shows while the
installed app starts (`apple-touch-startup-image` in `index.html`): the page's own launch screen at
each iPhone's size, so the page takes over without a jump. iOS picks by the system's light or dark
setting. `apps/web/tools/make-startup.mjs` makes them from a build and writes the `<link>` lines;
run it again when the launch screen changes. They are not precached.
