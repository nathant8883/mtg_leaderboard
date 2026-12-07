# Styling the web app (Tailwind CSS v4 on the v2 tokens)

The move from `App.css` to Tailwind is finished, and the app is on the v2 design ("Command Zone", Graphite). This is how a screen is styled now. The kit is documented in `src/ui/README.md` and the tokens in `packages/tokens/README.md`; this page is the short version of both.

## Setup

- Tailwind v4, CSS-first: there is no `tailwind.config.js`. The Vite plugin is `@tailwindcss/vite` (`vite.config.ts`).
- `src/index.css` is the entry point:

```css
@import "tailwindcss";
@import "@podpal/tokens/tokens.css";    /* every token as a CSS variable, night and day */
@import "@podpal/tokens/tailwind.css";  /* the tokens as a Tailwind theme, and the type-* utilities */
@import "./theme/fonts.css";            /* Eczar and Archivo, self-hosted */
@import "./styles/kit.css";             /* the kit: pp- classes behind src/ui */
@import "./styles/home.css";            /* one file per screen area: home-, stats-, me-, games-, play- */
…
```

- `tokens.css` and `tailwind.css` are generated from `packages/tokens/src`. Change a token there, then `npm run generate -w @podpal/tokens`.

## Tokens

| | Utility | In CSS |
|---|---|---|
| Colour | `bg-bg-canvas`, `bg-bg-surface`, `bg-bg-raised`, `text-text-primary`, `text-text-secondary`, `border-line-subtle`, `text-accent`, `bg-accent-soft`, `text-signal-gain`, `text-signal-loss`, `text-rarity-mythic`, `bg-mana-w` | `var(--color-bg-surface)` |
| Type | `type-display-xl` … `type-display-s`, `type-title`, `type-body`, `type-body-s`, `type-label`, `type-caption`, `type-stat-l` … `type-stat-s`; `font-display`, `font-ui` | `font: var(--type-title)` |
| Radius | `rounded-xs` 4, `rounded-sm` 8, `rounded-md` 14, `rounded-sheet` 24 | `var(--radius-md)` |
| Size | `px-gutter`, `min-h-touch`, `size-avatar-m`, `size-icon-s`, `h-tab-bar` | |
| Shadow | `elevation-0` … `elevation-3`; `scrim-art` over commander art | |
| Motion | `ease-standard`, `ease-exit`, `duration-(--motion-quick)` | `var(--motion-quick)` |

Spacing is Tailwind's own 4px scale (`p-4`, `gap-3`).

## Theme

Night and day. `data-theme="night" | "day"` on `<html>` picks the colours; `index.html` sets it before first paint and `useTheme()` from `src/theme` reads and sets the preference (System, Night, Day). A screen built on tokens needs nothing else. Text on commander art stays light in both themes: put `data-theme="night"` on its container.

## Fonts

Eczar (`font-display`) for names, titles and big numbers; Archivo (`font-ui`) for the rest, condensed with tabular figures in the `type-stat-*` styles. Both are variable woff2 files in `public/fonts`. Use a `type-*` class, not a family, size and weight of your own.

## The kit

Build a screen from `src/ui` (`import { Button, Row, Group, Sheet } from '../ui'`). Every component takes `className`, and a utility there always beats the kit's own style. See all of it at `/kit` in a dev build.

What an area needs and the kit lacks goes in that area's file in `src/styles/`, inside `@layer components`, under the area's prefix, on tokens. Do not write CSS against `pp-` classes.

```tsx
<Section title="Decks" link={{ label: 'All 6', to: routes.me() }}>
  <div className="rounded-md bg-bg-surface p-4">
    <p className="type-body-s text-text-secondary">Win rate</p>
    <p className="type-stat-l text-text-primary">42%</p>
  </div>
</Section>
```

## Rules

1. Universal resets stay in `@layer base`, and component styles in `@layer components`. Unlayered CSS beats every Tailwind utility.
2. Colours, type, radii and motion come from the tokens: no hex colours, no purple, and no gradients except scrims over art.
3. No `md:` or `lg:` variants: the app is one phone-width column at every screen size.
4. Icons are `<Icon name="…" />` from the set in `packages/tokens/src/icons.ts`. No emoji as icons.
5. Animations stop under `prefers-reduced-motion`; `useReducedMotion()` from the kit is for motion CSS cannot switch off.
6. Arbitrary values (`w-[120px]`) are for sizes the tokens do not name. `rounded-12` is not a utility; `rounded-[12px]` is, but a token radius is nearly always what is wanted.
7. The live game is fenced: `components/match-tracker/ActiveGame.tsx` and everything from `LIVE GAME FENCE` down in `index.css` keep their v1 look, hex colours and gradients included. Leave them as they are.

## Checking a screen

`tools/v2-check` (see its README) runs a seeded stack, shoots every route in night and day, and compares two runs pixel by pixel.
